import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../../editor/ScenePreview'

/**
 * The verbs the start title rolls through (James, 2–3 Dec): "What are you making today?", then animating, creating and
 * brewing (the cauldron's word). The first is the one screen readers hear and the one it settles on.
 */
export const TITLE_WORDS = ['making', 'animating', 'creating', 'brewing'] as const

/** How long each word stays, and how many times round before it settles on the first word (no endless motion). */
export const ROLL = { holdMs: 2600, rounds: 2 } as const

/** The word shown at step `step` (pure, for tests): round and round, then the first word for good. */
export function wordAt(step: number): number {
  const last = TITLE_WORDS.length * ROLL.rounds
  return step >= last ? 0 : step % TITLE_WORDS.length
}

/**
 * "What are you ___ today?" where the word rolls (James, 3 Dec, after the rolling headlines of Google Ads and Apple's pages):
 * the old word lifts away, blurring, as the next rises in sharp, in a warm highlight, and the space it takes widens or
 * narrows smoothly so "today?" glides along. Settles on "making" after two rounds; still for reduced motion.
 */
export function RollingTitle({ onRoll }: { onRoll?: () => void } = {}) {
  const still = prefersReducedMotion()
  const [step, setStep] = useState(0)
  const word = TITLE_WORDS[wordAt(step)]
  const [prev, setPrev] = useState<string | null>(null)
  const sizer = useRef<HTMLSpanElement>(null)
  const [width, setWidth] = useState<number | null>(null)

  useEffect(() => {
    if (still || step >= TITLE_WORDS.length * ROLL.rounds) return
    const t = window.setTimeout(() => {
      setPrev(TITLE_WORDS[wordAt(step)])
      setStep((s) => s + 1)
      onRoll?.()
    }, ROLL.holdMs)
    return () => window.clearTimeout(t)
  }, [step, still, onRoll])

  // the slot's width follows the word, measured from a hidden copy in the same type
  useLayoutEffect(() => {
    const w = sizer.current?.getBoundingClientRect().width
    if (w) setWidth(w)
  }, [word])

  return (
    <>
      <span className="dm-visually-hidden">What are you making today?</span>
      <span aria-hidden="true">
        What are you{' '}
        <span className="dm-roll" style={width ? { width } : undefined}>
          <span ref={sizer} className="dm-roll__sizer">
            {word}
          </span>
          {prev && !still ? (
            <span key={`out-${step}`} className="dm-roll__word dm-roll__word--out" onAnimationEnd={() => setPrev(null)}>
              {prev}
            </span>
          ) : null}
          <span key={`in-${step}`} className={step > 0 && !still ? 'dm-roll__word dm-roll__word--in' : 'dm-roll__word'}>
            {word}
          </span>
        </span>{' '}
        today?
      </span>
    </>
  )
}
