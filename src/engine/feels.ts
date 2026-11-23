import type { Feel } from './types'

/** Every feel maps 0-1 to 0-1, starts at 0 and ends at 1. */
export type FeelFn = (q: number) => number

function clamp01(v: number): number {
  if (!(v > 0)) return 0
  if (v > 1) return 1
  return v
}

/** Ease-in-out (cubic). */
export const glide: FeelFn = (q) => {
  const x = clamp01(q)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

/** A ball landing at the end: arrives, bounces back a little, settles at 1. Stays within 0-1. */
export const bounce: FeelFn = (q) => {
  const x = clamp01(q)
  if (x >= 1) return 1
  const n1 = 7.5625
  const d1 = 2.75
  if (x < 1 / d1) return n1 * x * x
  if (x < 2 / d1) {
    const y = x - 1.5 / d1
    return n1 * y * y + 0.75
  }
  if (x < 2.5 / d1) {
    const y = x - 2.25 / d1
    return n1 * y * y + 0.9375
  }
  const y = x - 2.625 / d1
  return n1 * y * y + 0.984375
}

/** Fast start, soft stop (quartic ease-out). */
export const zip: FeelFn = (q) => {
  const x = clamp01(q)
  return 1 - Math.pow(1 - x, 4)
}

/** Gentle sine drift around a straight line. Amplitude 0.08 keeps it within 0-1 and never backwards. */
export const float: FeelFn = (q) => {
  const x = clamp01(q)
  return clamp01(x + 0.08 * Math.sin(2 * Math.PI * x))
}

const FEELS: Record<Feel, FeelFn> = { glide, bounce, zip, float }

/** Applies a feel to a 0-1 input. The result is always within 0-1. */
export function applyFeel(feel: Feel, q: number): number {
  return clamp01(FEELS[feel](q))
}

export const ALL_FEELS: readonly Feel[] = ['glide', 'bounce', 'zip', 'float']
