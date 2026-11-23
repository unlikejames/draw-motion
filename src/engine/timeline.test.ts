import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { clampSettings, cycleLengthMs, lapLengthMs, movingTimeMs, normalizePauses } from './timeline'
import { baseMotion, makePath, pauseArb } from './testHelpers'

describe('movingTimeMs', () => {
  it('is 10 s at speed 0, 5.1 s at speed 50 and 0.2 s at speed 100', () => {
    expect(movingTimeMs(0)).toBe(10000)
    expect(movingTimeMs(50)).toBe(5100)
    expect(movingTimeMs(100)).toBe(200)
  })

  it('clamps speed outside 0-100 and treats NaN as 0', () => {
    expect(movingTimeMs(-20)).toBe(10000)
    expect(movingTimeMs(500)).toBe(200)
    expect(movingTimeMs(Number.NaN)).toBe(10000)
  })

  it('[PBT] gets shorter as speed rises and stays within 200-10000 ms', () => {
    fc.assert(
      fc.property(fc.double({ min: -50, max: 150, noNaN: true }), fc.double({ min: -50, max: 150, noNaN: true }), (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a]
        const slow = movingTimeMs(lo)
        const fast = movingTimeMs(hi)
        return fast <= slow && fast >= 200 && slow <= 10000
      }),
    )
  })
})

describe('clampSettings', () => {
  it('limits speed and spacing to 0-100 and smoothness to 0-1', () => {
    const m = clampSettings({ ...baseMotion, speed: 140, spacing: -5, smoothness: 3 })
    expect([m.speed, m.spacing, m.smoothness]).toEqual([100, 0, 1])
  })

  it('[PBT] always returns values in range', () => {
    fc.assert(
      fc.property(fc.double(), fc.double(), fc.double(), (speed, spacing, smoothness) => {
        const m = clampSettings({ ...baseMotion, speed, spacing, smoothness })
        return m.speed >= 0 && m.speed <= 100 && m.spacing >= 0 && m.spacing <= 100 && m.smoothness >= 0 && m.smoothness <= 1
      }),
    )
  })
})

describe('normalizePauses', () => {
  it('sorts by position', () => {
    const s = normalizePauses([{ at: 0.8, seconds: 1 }, { at: 0.2, seconds: 2 }])
    expect(s).toEqual([{ at: 0.2, ms: 2000 }, { at: 0.8, ms: 1000 }])
  })

  it('adds up pauses at the same place', () => {
    expect(normalizePauses([{ at: 0.5, seconds: 1 }, { at: 0.5, seconds: 0.5 }])).toEqual([{ at: 0.5, ms: 1500 }])
  })

  it('clamps at to 0-1 and negative seconds to 0 (dropped)', () => {
    expect(normalizePauses([{ at: 4, seconds: 1 }, { at: -1, seconds: 1 }, { at: 0.5, seconds: -3 }])).toEqual([
      { at: 0, ms: 1000 },
      { at: 1, ms: 1000 },
    ])
  })

  it('ignores NaN and infinite seconds', () => {
    expect(normalizePauses([{ at: 0.5, seconds: Number.NaN }, { at: 0.5, seconds: Infinity }])).toEqual([])
  })

  it('[PBT] keeps the total pause time when pauses are merged', () => {
    fc.assert(
      fc.property(fc.array(pauseArb, { maxLength: 8 }), (pauses) => {
        const want = pauses.reduce((sum, p) => sum + p.seconds * 1000, 0)
        const got = normalizePauses(pauses).reduce((sum, s) => sum + s.ms, 0)
        return Math.abs(want - got) < 1e-6
      }),
    )
  })

  it('[PBT] result is sorted with unique positions inside 0-1', () => {
    fc.assert(
      fc.property(fc.array(pauseArb, { maxLength: 8 }), (pauses) => {
        const s = normalizePauses(pauses)
        return s.every((x, k) => x.at >= 0 && x.at <= 1 && (k === 0 || x.at > s[k - 1].at))
      }),
    )
  })
})

describe('lap and cycle length', () => {
  it('lap = moving time plus all pauses', () => {
    const path = makePath({ motion: { speed: 50 }, pauses: [{ at: 0.3, seconds: 1.5 }, { at: 0.6, seconds: 2 }] })
    expect(lapLengthMs(path)).toBe(5100 + 3500)
  })

  it('ping-pong cycle is two laps; every other mode is one lap', () => {
    const lap = lapLengthMs(makePath())
    expect(cycleLengthMs(makePath({ motion: { loop: true, reverse: true } }))).toBe(lap * 2)
    expect(cycleLengthMs(makePath({ motion: { loop: true, reverse: false } }))).toBe(lap)
    expect(cycleLengthMs(makePath({ motion: { loop: false, reverse: true } }))).toBe(lap)
  })
})
