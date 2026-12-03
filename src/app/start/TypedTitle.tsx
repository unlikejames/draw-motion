import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../../editor/ScenePreview'

/**
 * The verbs the start title types in turn (James, 2–3 Dec): "What are you making today?", then animating, creating and
 * brewing (the cauldron's word). The first is the one screen readers hear and the one it settles on.
 */
export const TITLE_WORDS = ['making', 'animating', 'creating', 'brewing'] as const

/**
 * The typing, in milliseconds. A key every 55–95 ms (never even, as a hand types); taking a word back is quicker, a steady
 * 38 ms a letter; the caret blinks twice between (530 ms on, 530 off: the system caret's pace) and stays solid while it
 * types or takes back, round and round for as long as the start screen is open.
 */
export const TYPING = { keyMin: 55, keyMax: 95, erase: 38, blink: 530, blinks: 2, gap: 220, rounds: 2 } as const

export type TypeStep =
  | { kind: 'type'; word: number; letters: number; ms: number }
  | { kind: 'blink'; word: number; ms: number }
  | { kind: 'erase'; word: number; letters: number; ms: number }
  | { kind: 'gap'; word: number; ms: number }
  | { kind: 'done'; word: number }

/** A key's time, uneven but the same every visit (pure, for tests). */
export function keyMs(word: number, letter: number): number {
  const n = Math.sin((word + 1) * 12.9898 + (letter + 1) * 78.233) * 43758.5453
  return Math.round(TYPING.keyMin + (n - Math.floor(n)) * (TYPING.keyMax - TYPING.keyMin))
}

/**
 * The whole performance as steps (pure, for tests): the first word is already there, so it starts by blinking; then take it
 * back, pause, type the next, blink twice, and so on, two rounds; it ends typing the first word again, blinking, done.
 */
export function typingScript(): TypeStep[] {
  const steps: TypeStep[] = []
  const blink = (word: number) => steps.push({ kind: 'blink', word, ms: TYPING.blink * 2 * TYPING.blinks })
  const words = TITLE_WORDS.length * TYPING.rounds
  blink(0)
  for (let i = 0; i < words; i++) {
    const from = i % TITLE_WORDS.length
    const to = (i + 1) % TITLE_WORDS.length
    for (let n = TITLE_WORDS[from].length - 1; n >= 0; n--) steps.push({ kind: 'erase', word: from, letters: n, ms: TYPING.erase })
    steps.push({ kind: 'gap', word: to, ms: TYPING.gap })
    for (let n = 1; n <= TITLE_WORDS[to].length; n++) steps.push({ kind: 'type', word: to, letters: n, ms: keyMs(to, n) })
    blink(to)
  }
  steps.push({ kind: 'done', word: 0 })
  return steps
}

/**
 * "What are you ___ today?" typed like a person at a keyboard (James, 3 Dec): each word typed letter by letter behind a
 * caret, the caret blinks twice, the word is taken back and the next one typed. The centred sentence narrows and widens a
 * letter at a time with it. `onWord` runs as each new word starts (the banner's glow). Screen readers
 * hear the plain title once; with reduced motion it is the first word, still, with no caret.
 */
export function TypedTitle({ onWord }: { onWord?: () => void } = {}) {
  const still = prefersReducedMotion()
  const [word, setWord] = useState(0)
  const [letters, setLetters] = useState<number>(TITLE_WORDS[0].length)
  const [caret, setCaret] = useState<'solid' | 'blink' | 'gone'>(still ? 'gone' : 'blink')
  const onWordRef = useRef(onWord)
  onWordRef.current = onWord

  useEffect(() => {
    if (still) return
    const script = typingScript()
    let i = 0
    let timer = 0
    const next = () => {
      // it never settles (James, 3 Dec): at the end it carries on from the first word's take-back, so the title keeps
      // typing however long the page is open, and again each time the start screen comes back
      if (script[i]?.kind === 'done' || i >= script.length) i = 1
      const s = script[i++]
      if (!s || s.kind === 'done') return
      setWord(s.word)
      if (s.kind === 'blink') setCaret('blink')
      else setCaret('solid')
      if (s.kind === 'type' || s.kind === 'erase') setLetters(s.letters)
      if (s.kind === 'gap') {
        setLetters(0)
        onWordRef.current?.()
      }
      timer = window.setTimeout(next, s.ms)
    }
    next()
    return () => window.clearTimeout(timer)
  }, [still])

  const text = TITLE_WORDS[word].slice(0, letters)
  // the letters sit in the line itself, so the sentence narrows and widens a letter at a time, centred, with the caret
  // always right after the last letter
  return (
    <>
      <span className="dm-visually-hidden">What are you making today?</span>
      <span aria-hidden="true">
        What are you <span className="dm-typed__word">{text}</span>
        <span className={`dm-typed__caret dm-typed__caret--${caret}`} /> today?
      </span>
    </>
  )
}
