import fc from 'fast-check'
import type { Feel, MotionSettings, Path, PausePoint } from './types'

export const baseMotion: MotionSettings = {
  speed: 50,
  spacing: 0,
  loop: false,
  reverse: false,
  faceDirection: false,
  smoothness: 0,
}

export function makePath(overrides: Partial<Omit<Path, 'motion'>> & { motion?: Partial<MotionSettings> } = {}): Path {
  const { motion, ...rest } = overrides
  return {
    id: 'p',
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    pauses: [],
    feel: 'glide',
    ...rest,
    motion: { ...baseMotion, ...motion },
  }
}

/** Whole-number settings and half-second pauses keep every time an exact whole ms. */
export const motionArb: fc.Arbitrary<MotionSettings> = fc.record({
  speed: fc.integer({ min: 0, max: 100 }),
  spacing: fc.integer({ min: 0, max: 100 }),
  loop: fc.boolean(),
  reverse: fc.boolean(),
  faceDirection: fc.boolean(),
  smoothness: fc.constant(0),
})

export const pauseArb: fc.Arbitrary<PausePoint> = fc.record({
  at: fc.integer({ min: 0, max: 20 }).map((n) => n / 20),
  seconds: fc.integer({ min: 1, max: 6 }).map((n) => n / 2),
})

export const feelArb: fc.Arbitrary<Feel> = fc.constantFrom<Feel>('glide', 'bounce', 'zip', 'steady')

export const pathArb: fc.Arbitrary<Path> = fc
  .record({
    motion: motionArb,
    pauses: fc.array(pauseArb, { maxLength: 4 }),
    feel: feelArb,
  })
  .map(({ motion, pauses, feel }) => makePath({ motion, pauses, feel }))
