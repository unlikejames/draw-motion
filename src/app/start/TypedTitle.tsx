import { useEffect, useState } from 'react'
import { prefersReducedMotion } from '../../editor/ScenePreview'

/**
 * The verbs the start page's title types in turn (James, 2 Dec): "What are you making today?", then animating, creating and
 * brewing (the cauldron's word). Four, short, all about the user's own work; the first is the one screen readers hear.
 */
export const TITLE_WORDS = ['making', 'animating', 'creating', 'brewing'] as const

/** Milliseconds: each letter typed, each letter taken back, a whole word held, the pause before the next word. */
export const TYPE_MS = { type: 75, erase: 40, hold: 2400, gap: 350 } as const

/** The word and how much of it shows at step `step` of the loop (pure, for tests). */
export function typedAt(elapsed: number): { word: number; letters: number } {
  let t = elapsed
  for (;;) {
    for (let w = 0; w < TITLE_WORDS.length; w++) {
      const n = TITLE_WORDS[w].length
      const typing = n * TYPE_MS.type
      if (t < typing) return { word: w, letters: Math.floor(t / TYPE_MS.type) + 1 }
      t -= typing
      if (t < TYPE_MS.hold) return { word: w, letters: n }
      t -= TYPE_MS.hold
      const erasing = n * TYPE_MS.erase
      if (t < erasing) return { word: w, letters: n - Math.floor(t / TYPE_MS.erase) - 1 }
      t -= erasing
      if (t < TYPE_MS.gap) return { word: (w + 1) % TITLE_WORDS.length, letters: 0 }
      t -= TYPE_MS.gap
    }
  }
}

/** The first word is shown whole first, then the loop runs from its hold. */
const START_AT = TITLE_WORDS[0].length * TYPE_MS.type

/**
 * "What are you ___ today?" with the word typed, held, taken back and the next one typed, behind a thin caret. Screen readers
 * hear the plain title once; with reduced motion the first word stays, still.
 */
export function TypedTitle() {
  const still = prefersReducedMotion()
  const [shown, setShown] = useState<{ word: number; letters: number }>({ word: 0, letters: TITLE_WORDS[0].length })
  useEffect(() => {
    if (still) return
    const begin = performance.now() - START_AT
    let timer = 0
    const tick = () => {
      const next = typedAt(performance.now() - begin)
      setShown((was) => (was.word === next.word && was.letters === next.letters ? was : next))
      timer = window.setTimeout(tick, 30)
    }
    timer = window.setTimeout(tick, 30)
    return () => window.clearTimeout(timer)
  }, [still])
  const word = TITLE_WORDS[shown.word].slice(0, Math.max(0, shown.letters))
  return (
    <>
      <span className="dm-visually-hidden">What are you making today?</span>
      <span aria-hidden="true">
        What are you <span className="dm-typed">{word}</span>
        {still ? null : <span className="dm-typed__caret" />} today?
      </span>
    </>
  )
}
