import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { cycleLengthMs, headStartMs, lapLengthMs, lapState } from './timeline'
import { makePath, pathArb } from './testHelpers'

const time = fc.integer({ min: 0, max: 200000 })
const index = fc.integer({ min: 0, max: 6 })

describe('headStartMs', () => {
  it('is i x spacing% x moving time', () => {
    const path = makePath({ motion: { speed: 50, spacing: 20 } })
    expect(headStartMs(path, 0)).toBe(0)
    expect(headStartMs(path, 1)).toBeCloseTo(1020)
    expect(headStartMs(path, 3)).toBeCloseTo(3060)
  })
})

describe('lapState', () => {
  const lap = 5100 // speed 50, no pauses

  it('loop off, reverse off: runs to the end and holds there', () => {
    const p = makePath({ motion: { speed: 50 } })
    expect(lapState(p, 0, 0).u).toBe(0)
    expect(lapState(p, 0, 1000).u).toBe(1000)
    expect(lapState(p, 0, 999999).u).toBe(lap)
    expect(lapState(p, 0, 999999).backward).toBe(false)
  })

  it('loop off, reverse on: runs from the end back to the start and holds', () => {
    const p = makePath({ motion: { speed: 50, reverse: true } })
    expect(lapState(p, 0, 0)).toMatchObject({ u: lap, backward: true })
    expect(lapState(p, 0, 1000).u).toBe(lap - 1000)
    expect(lapState(p, 0, 999999).u).toBe(0)
  })

  it('loop on: wraps each lap', () => {
    const p = makePath({ motion: { speed: 50, loop: true } })
    expect(lapState(p, 0, lap + 700)).toMatchObject({ u: 700, cycle: 1, backward: false })
  })

  it('loop and reverse: forward, then backward, then forward again', () => {
    const p = makePath({ motion: { speed: 50, loop: true, reverse: true } })
    expect(lapState(p, 0, 1000)).toMatchObject({ u: 1000, backward: false })
    expect(lapState(p, 0, lap + 1000)).toMatchObject({ u: lap - 1000, backward: true })
    expect(lapState(p, 0, 2 * lap + 1000)).toMatchObject({ u: 1000, backward: false, cycle: 1 })
  })

  it('places objects spread out like a train at time 0 (head start, not bunched)', () => {
    const p = makePath({ motion: { speed: 50, spacing: 10 } })
    const us = [0, 1, 2, 3].map((i) => lapState(p, i, 0).u)
    expect(us).toEqual([0, 510, 1020, 1530].map((v) => expect.closeTo(v, 6)))
  })

  it('treats negative and NaN time as 0', () => {
    const p = makePath()
    expect(lapState(p, 0, -50).u).toBe(0)
    expect(lapState(p, 0, Number.NaN).u).toBe(0)
  })

  it('[PBT] spacing 0 gives every object the same clock', () => {
    fc.assert(
      fc.property(pathArb, time, index, (path, t, i) => {
        const flat = makePath({ ...path, motion: { ...path.motion, spacing: 0 } })
        return lapState(flat, i, t).u === lapState(flat, 0, t).u
      }),
    )
  })

  it('[PBT] head start grows with the object number and with spacing', () => {
    fc.assert(
      fc.property(pathArb, index, index, fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), (path, a, b, s1, s2) => {
        const [i1, i2] = a <= b ? [a, b] : [b, a]
        const [lo, hi] = s1 <= s2 ? [s1, s2] : [s2, s1]
        const withSpacing = (s: number) => makePath({ ...path, motion: { ...path.motion, spacing: s } })
        return headStartMs(withSpacing(lo), i2) >= headStartMs(withSpacing(lo), i1) && headStartMs(withSpacing(hi), i1) >= headStartMs(withSpacing(lo), i1)
      }),
    )
  })

  it('[PBT] reverse twice is the identity: forward time = lap - reverse time (no loop)', () => {
    fc.assert(
      fc.property(pathArb, time, index, (path, t, i) => {
        const fwd = makePath({ ...path, motion: { ...path.motion, loop: false, reverse: false } })
        const rev = makePath({ ...path, motion: { ...path.motion, loop: false, reverse: true } })
        const lap = lapLengthMs(fwd)
        return Math.abs(lapState(fwd, i, t).u - (lap - lapState(rev, i, t).u)) < 1e-9
      }),
    )
  })

  it('[PBT] u always stays inside the lap, and the same t gives the same answer', () => {
    fc.assert(
      fc.property(pathArb, time, index, (path, t, i) => {
        const a = lapState(path, i, t)
        const b = lapState(path, i, t)
        return a.u >= 0 && a.u <= a.lapMs && a.u === b.u && a.backward === b.backward
      }),
    )
  })

  it('[PBT] with loop on, the motion repeats after one cycle', () => {
    fc.assert(
      fc.property(pathArb, time, index, (path, t, i) => {
        const looped = makePath({ ...path, motion: { ...path.motion, loop: true } })
        const cycle = cycleLengthMs(looped)
        const a = lapState(looped, i, t)
        const b = lapState(looped, i, t + cycle)
        const diff = Math.abs(a.u - b.u)
        const wrapped = Math.abs(diff - a.lapMs) < 1e-6 // sits right on the lap seam
        return (diff < 1e-6 && a.backward === b.backward) || wrapped
      }),
    )
  })
})
