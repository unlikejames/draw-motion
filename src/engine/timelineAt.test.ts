import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { applyFeel } from './feels'
import { cycleLengthMs, fractionAtLapTime, lapLengthMs, movingTimeMs, normalizePauses, timelineAt } from './timeline'
import { makePath, pathArb } from './testHelpers'
import type { Feel } from './types'

const time = fc.integer({ min: 0, max: 200000 })
const slack = 1e-9

describe('fractionAtLapTime (known values)', () => {
  const M = 5100 // speed 50

  it('with no pauses it is the plain feel', () => {
    const p = makePath({ feel: 'zip' })
    expect(fractionAtLapTime(p, M * 0.3)).toBeCloseTo(applyFeel('zip', 0.3))
  })

  it('stops at the pause point, holds, then carries on', () => {
    const p = makePath({ feel: 'glide', pauses: [{ at: 0.5, seconds: 2 }] })
    expect(fractionAtLapTime(p, M * 0.5 - 1)).toBeLessThan(0.5)
    expect(fractionAtLapTime(p, M * 0.5 + 1)).toBe(0.5)
    expect(fractionAtLapTime(p, M * 0.5 + 1999)).toBe(0.5)
    expect(fractionAtLapTime(p, M * 0.5 + 2000 + 100)).toBeGreaterThan(0.5)
  })

  it('applies the feel to each stretch on its own', () => {
    const p = makePath({ feel: 'glide', pauses: [{ at: 0.5, seconds: 1 }] })
    // a quarter of the way into the first stretch: q = 0.25
    expect(fractionAtLapTime(p, M * 0.125)).toBeCloseTo(0.5 * applyFeel('glide', 0.25))
    // a quarter of the way into the second stretch
    expect(fractionAtLapTime(p, M * 0.5 + 1000 + M * 0.125)).toBeCloseTo(0.5 + 0.5 * applyFeel('glide', 0.25))
  })

  it('pause at the start holds at 0, pause at the end holds at 1', () => {
    const p = makePath({ pauses: [{ at: 0, seconds: 1 }, { at: 1, seconds: 1 }] })
    expect(fractionAtLapTime(p, 500)).toBe(0)
    expect(fractionAtLapTime(p, 1000 + M)).toBe(1)
    expect(lapLengthMs(p)).toBe(M + 2000)
  })

  it('adds up two pauses at the same place', () => {
    const p = makePath({ pauses: [{ at: 0.4, seconds: 1 }, { at: 0.4, seconds: 1 }] })
    expect(fractionAtLapTime(p, M * 0.4 + 1900)).toBe(0.4)
    expect(fractionAtLapTime(p, M * 0.4 + 2100)).toBeGreaterThan(0.4)
  })

  it('handles several pauses', () => {
    const p = makePath({ pauses: [{ at: 0.25, seconds: 1 }, { at: 0.75, seconds: 3 }] })
    expect(fractionAtLapTime(p, M * 0.25 + 500)).toBe(0.25)
    expect(fractionAtLapTime(p, M * 0.75 + 1000 + 2500)).toBe(0.75)
  })

  it('bounce lands on the pause point without passing it', () => {
    const p = makePath({ feel: 'bounce', pauses: [{ at: 0.5, seconds: 1 }] })
    for (let u = 0; u <= M * 0.5; u += 25) expect(fractionAtLapTime(p, u)).toBeLessThanOrEqual(0.5 + slack)
  })
})

describe('timelineAt (known values)', () => {
  it('without loop, the object waits at the end', () => {
    const p = makePath({ motion: { speed: 50 } })
    expect(timelineAt(p, 0, 999999).f).toBe(1)
  })

  it('reverse without loop ends at the start', () => {
    const p = makePath({ motion: { speed: 50, reverse: true } })
    expect(timelineAt(p, 0, 0).f).toBe(1)
    expect(timelineAt(p, 0, 999999).f).toBe(0)
  })

  it('pauses sit at the same place on the way back', () => {
    const p = makePath({ motion: { speed: 50, reverse: true }, pauses: [{ at: 0.5, seconds: 2 }] })
    const lap = lapLengthMs(p)
    // backward: the pause window on the lap timeline is mirrored in time
    const u = 5100 * 0.5 + 1000
    expect(timelineAt(p, 0, lap - u).f).toBe(0.5)
  })

  it('objects start spread out and each stops at the pause when it gets there', () => {
    const p = makePath({ motion: { speed: 50, spacing: 20 }, pauses: [{ at: 0.5, seconds: 2 }] })
    const front = timelineAt(p, 1, 1530) // clock 2550: arrives at the stop
    const back = timelineAt(p, 0, 1530) // clock 1530: still moving
    expect(front.f).toBe(0.5)
    expect(back.f).toBeLessThan(0.5)
    expect(timelineAt(p, 1, 0).f).toBeGreaterThan(timelineAt(p, 0, 0).f)
  })

  it('with loop, pauses repeat every lap', () => {
    const p = makePath({ motion: { speed: 50, loop: true }, pauses: [{ at: 0.5, seconds: 2 }] })
    const lap = lapLengthMs(p)
    expect(timelineAt(p, 0, 5100 * 0.5 + 500).f).toBe(0.5)
    expect(timelineAt(p, 0, lap * 3 + 5100 * 0.5 + 500).f).toBe(0.5)
  })
})

describe('timeline (properties)', () => {
  it('[PBT] fraction is always within 0-1', () => {
    fc.assert(fc.property(pathArb, time, fc.integer({ min: 0, max: 5 }), (path, t, i) => {
      const f = timelineAt(path, i, t).f
      return f >= 0 && f <= 1
    }))
  })

  it('[PBT] total trip time = moving time + pauses: f is 1 at the end of the lap and 0 at its start', () => {
    fc.assert(fc.property(pathArb, (path) => {
      const lap = lapLengthMs(path)
      const sum = normalizePauses(path.pauses).reduce((s, x) => s + x.ms, movingTimeMs(path.motion.speed))
      return Math.abs(lap - sum) < 1e-9 && fractionAtLapTime(path, lap) === 1 && fractionAtLapTime(path, 0) === 0
    }))
  })

  it('[PBT] with no pauses the result is the plain feel', () => {
    fc.assert(fc.property(pathArb, fc.double({ min: 0, max: 1, noNaN: true }), (path, q) => {
      const plain = makePath({ feel: path.feel, motion: path.motion })
      const moving = movingTimeMs(plain.motion.speed)
      return Math.abs(fractionAtLapTime(plain, q * moving) - applyFeel(plain.feel, q)) < 1e-9
    }))
  })

  it('[PBT] the object does not move during a pause, and sits exactly on the pause point', () => {
    fc.assert(fc.property(pathArb, fc.nat(), fc.double({ min: 0, max: 0.99, noNaN: true }), (path, pick, r) => {
      const stops = normalizePauses(path.pauses)
      fc.pre(stops.length > 0)
      const k = pick % stops.length
      const moving = movingTimeMs(path.motion.speed)
      const before = stops.slice(0, k).reduce((s, x) => s + x.ms, 0)
      const start = moving * stops[k].at + before
      const u = start + 1e-6 + r * (stops[k].ms - 2e-6)
      return Math.abs(fractionAtLapTime(path, u) - stops[k].at) < slack
    }))
  })

  it('[PBT] going forward, the fraction never decreases (glide, zip, steady)', () => {
    fc.assert(fc.property(pathArb, fc.constantFrom<Feel>('glide', 'zip', 'steady'), time, time, (path, feel, a, b) => {
      const p = makePath({ ...path, feel, motion: path.motion })
      const [lo, hi] = a <= b ? [a, b] : [b, a]
      return fractionAtLapTime(p, lo) <= fractionAtLapTime(p, hi) + slack
    }))
  })

  it('[PBT] before the first stop, the object never passes it (even with bounce)', () => {
    fc.assert(fc.property(pathArb, fc.double({ min: 0, max: 1, noNaN: true }), (path, r) => {
      const stops = normalizePauses(path.pauses)
      fc.pre(stops.length > 0)
      const arrive = movingTimeMs(path.motion.speed) * stops[0].at
      return fractionAtLapTime(path, r * arrive) <= stops[0].at + slack
    }))
  })

  it('[PBT] with loop on, the motion repeats after one cycle (pauses too)', () => {
    fc.assert(fc.property(pathArb, time, fc.integer({ min: 0, max: 5 }), (path, t, i) => {
      const looped = makePath({ ...path, motion: { ...path.motion, loop: true } })
      const cycle = cycleLengthMs(looped)
      const a = timelineAt(looped, i, t)
      const b = timelineAt(looped, i, t + cycle)
      const onSeam = Math.abs(Math.abs(a.state.u - b.state.u) - a.state.lapMs) < 1e-6
      return onSeam || Math.abs(a.f - b.f) < 1e-6
    }))
  })

  it('[PBT] reverse is the forward motion played backwards in time (no loop, spacing 0)', () => {
    fc.assert(fc.property(pathArb, time, (path, t) => {
      const base = { ...path.motion, loop: false, spacing: 0 }
      const fwd = makePath({ ...path, motion: { ...base, reverse: false } })
      const rev = makePath({ ...path, motion: { ...base, reverse: true } })
      const lap = lapLengthMs(fwd)
      const mirrored = timelineAt(fwd, 0, lap - Math.min(t, lap)).f
      return Math.abs(timelineAt(rev, 0, t).f - mirrored) < 1e-9
    }))
  })

  it('[PBT] same time, same answer (no hidden state)', () => {
    fc.assert(fc.property(pathArb, time, (path, t) => timelineAt(path, 1, t).f === timelineAt(path, 1, t).f))
  })
})

describe('steady feel with pauses', () => {
  const M = 5100 // speed 50

  it('moves in a straight line, holds exactly at the pause, then carries on at the same pace', () => {
    const p = makePath({ feel: 'steady', pauses: [{ at: 0.5, seconds: 2 }] })
    expect(fractionAtLapTime(p, M * 0.25)).toBeCloseTo(0.25, 9)
    expect(fractionAtLapTime(p, M * 0.5 + 1000)).toBe(0.5)
    expect(fractionAtLapTime(p, M * 0.5 + 2000 + M * 0.25)).toBeCloseTo(0.75, 9)
  })

  /** Where a steady object should be: straight-line progress on each moving stretch, held at each stop. */
  function expectedFraction(stops: { at: number; ms: number }[], movingMs: number, u: number): number {
    let held = 0
    for (const stop of stops) {
      const start = stop.at * movingMs + held
      if (u < start) return (u - held) / movingMs
      if (u < start + stop.ms) return stop.at
      held += stop.ms
    }
    return Math.min(1, (u - held) / movingMs)
  }

  it('[PBT] at any time the fraction is straight-line progress between stops and exactly the stop while holding', () => {
    const pauses = fc.uniqueArray(fc.integer({ min: 1, max: 19 }), { maxLength: 4 }).chain((ats) =>
      fc.tuple(...ats.map((n) => fc.integer({ min: 1, max: 6 }).map((s) => ({ at: n / 20, seconds: s / 2 })))),
    )
    fc.assert(
      fc.property(pauses, fc.integer({ min: 0, max: 100 }), fc.double({ min: 0, max: 1, noNaN: true }), (list, speed, share) => {
        const path = makePath({ feel: 'steady', pauses: list, motion: { speed } })
        const movingMs = movingTimeMs(speed)
        const stops = normalizePauses(list)
        const u = share * lapLengthMs(path)
        expect(Math.abs(fractionAtLapTime(path, u) - expectedFraction(stops, movingMs, u))).toBeLessThan(1e-9)
      }),
    )
  })
})
