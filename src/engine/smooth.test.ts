import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { preparePath } from './path'
import { rawPose } from './pose'
import { MAX_SMOOTHNESS, STEP_MS, runStartMs, smoothAlpha, smoothedPose, stepPose, wrapAngle } from './smooth'
import { makePath, pathArb } from './testHelpers'
import type { Feel, Pose } from './types'

const poseArb: fc.Arbitrary<Pose> = fc.record({
  x: fc.double({ min: -1000, max: 1000, noNaN: true }),
  y: fc.double({ min: -1000, max: 1000, noNaN: true }),
  angle: fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
})
const unit = fc.double({ min: 0, max: 1, noNaN: true })
const time = fc.integer({ min: 0, max: 30000 })

const line = [{ x: 0, y: 0 }, { x: 1000, y: 0 }]

describe('smoothAlpha', () => {
  it('follows alpha = 1 - smoothness^(step / 16)', () => {
    expect(smoothAlpha(0)).toBe(1)
    expect(smoothAlpha(0.5)).toBeCloseTo(1 - Math.pow(0.5, STEP_MS / 16))
  })

  it('never reaches 0, so smoothness 1 does not freeze the object', () => {
    expect(smoothAlpha(1)).toBeGreaterThan(0)
    expect(smoothAlpha(1)).toBeCloseTo(1 - Math.pow(MAX_SMOOTHNESS, STEP_MS / 16))
  })

  it('[PBT] stays within 0-1 and falls as smoothness rises', () => {
    fc.assert(fc.property(unit, unit, (a, b) => {
      const [lo, hi] = a <= b ? [a, b] : [b, a]
      return smoothAlpha(lo) >= smoothAlpha(hi) && smoothAlpha(lo) <= 1 && smoothAlpha(hi) > 0
    }))
  })
})

describe('wrapAngle and stepPose', () => {
  it('takes the short way round (359 to 1 degrees)', () => {
    const deg = Math.PI / 180
    expect(wrapAngle(1 * deg - 359 * deg)).toBeCloseTo(2 * deg)
    const next = stepPose({ x: 0, y: 0, angle: 359 * deg }, { x: 0, y: 0, angle: 1 * deg }, 0.5)
    expect(next.angle).toBeCloseTo(360 * deg) // moved up through 360, not down through 180
  })

  it('[PBT] a step lands between the old and new value (x, y and the short way for angle)', () => {
    fc.assert(fc.property(poseArb, poseArb, unit, (s, target, alpha) => {
      const r = stepPose(s, target, alpha)
      const within = (v: number, a: number, b: number) => v >= Math.min(a, b) - 1e-9 && v <= Math.max(a, b) + 1e-9
      const turn = wrapAngle(target.angle - s.angle)
      const done = r.angle - s.angle
      const okAngle = turn >= 0 ? done >= -1e-9 && done <= turn + 1e-9 : done <= 1e-9 && done >= turn - 1e-9
      return within(r.x, s.x, target.x) && within(r.y, s.y, target.y) && okAngle
    }))
  })
})

describe('smoothedPose', () => {
  it('smoothness 0 gives the raw pose', () => {
    const path = makePath({ points: line, motion: { smoothness: 0 } })
    const prepared = preparePath(line)
    expect(smoothedPose(path, prepared, 0, 1234)).toEqual(rawPose(path, prepared, 0, 1234))
  })

  it('starts at the raw pose and then lags behind it', () => {
    const path = makePath({ points: line, feel: 'zip', motion: { smoothness: 0.8, speed: 50 } })
    const prepared = preparePath(line)
    expect(smoothedPose(path, prepared, 0, 0)).toEqual(rawPose(path, prepared, 0, 0))
    const raw = rawPose(path, prepared, 0, 500)
    const smooth = smoothedPose(path, prepared, 0, 500)
    expect(smooth.x).toBeGreaterThan(0)
    expect(smooth.x).toBeLessThan(raw.x)
  })

  it('catches up once the motion ends', () => {
    const path = makePath({ points: line, motion: { smoothness: 0.8, speed: 50 } })
    const prepared = preparePath(line)
    expect(smoothedPose(path, prepared, 0, 30000).x).toBeCloseTo(1000, 1)
  })

  it('smoothness 1 still moves', () => {
    const path = makePath({ points: line, motion: { smoothness: 1, speed: 100 } })
    expect(smoothedPose(path, preparePath(line), 0, 2000).x).toBeGreaterThan(0)
  })

  it('in a plain loop the filter restarts at the jump back to the start', () => {
    const path = makePath({ points: line, motion: { smoothness: 0.9, speed: 50, loop: true } })
    const prepared = preparePath(line)
    expect(runStartMs(path, 0, 5100 + 40)).toBe(5100)
    expect(smoothedPose(path, prepared, 0, 5100).x).toBe(0)
  })

  it('ping-pong never restarts', () => {
    const path = makePath({ points: line, motion: { smoothness: 0.9, speed: 50, loop: true, reverse: true } })
    expect(runStartMs(path, 0, 20000)).toBe(0)
  })

  it('[PBT] the same time gives the same pose whatever frame rate led up to it', () => {
    fc.assert(
      fc.property(pathArb, fc.double({ min: 0.05, max: 0.95, noNaN: true }), fc.integer({ min: 1, max: 2 }), (base, smoothness, seconds) => {
        const path = makePath({ ...base, points: line, motion: { ...base.motion, smoothness } })
        const prepared = preparePath(line)
        const target = seconds * 1000
        const reach = (frameMs: number): Pose => {
          for (let t = 0; t <= target; t += frameMs) smoothedPose(path, prepared, 1, t)
          return smoothedPose(path, prepared, 1, target)
        }
        const direct = smoothedPose(path, prepared, 1, target)
        return [1000 / 30, 1000 / 60, 33].every((ms) => {
          const got = reach(ms)
          return got.x === direct.x && got.y === direct.y && got.angle === direct.angle
        })
      }),
      { numRuns: 10 },
    )
  })

  // Between two filter steps the output blends the two step values in a straight line, so on a
  // curved feel it can sit a hair ahead of the raw curve. It never passes the next step's raw value.
  it('[PBT] only lags: never ahead of the raw position one step later, never behind the start (forward, no loop)', () => {
    fc.assert(
      fc.property(fc.constantFrom<Feel>('glide', 'zip', 'steady'), unit, time, (feel, smoothness, t) => {
        const path = makePath({ points: line, feel, motion: { smoothness, speed: 50 } })
        const prepared = preparePath(line)
        const s = smoothedPose(path, prepared, 0, t)
        const rawNext = rawPose(path, prepared, 0, t + STEP_MS)
        return s.x >= -1e-9 && s.x <= rawNext.x + 1e-9
      }),
    )
  })

  it('[PBT] smoothness 0 always returns the unfiltered pose', () => {
    fc.assert(
      fc.property(pathArb, time, fc.integer({ min: 0, max: 4 }), (base, t, i) => {
        const path = makePath({ ...base, points: line, motion: { ...base.motion, smoothness: 0 } })
        const prepared = preparePath(line)
        const a = smoothedPose(path, prepared, i, t)
        const b = rawPose(path, prepared, i, t)
        return a.x === b.x && a.y === b.y && a.angle === b.angle
      }),
    )
  })
})
