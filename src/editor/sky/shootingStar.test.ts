import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  ANGLE_DEG,
  FIRST_DELAY_MS,
  FLIGHT_MS,
  GAP_LONG_MS,
  GAP_SHORT_MS,
  SKY_HEIGHT,
  STAR_HEAD,
  STAR_WIDTH,
  TRAVEL,
  flightBox,
  flightTrack,
  flightFrame,
  flightKeyframes,
  gapAfterMs,
  pickStart,
  rectsTouch,
  remainingAfterPause,
  starStartMs,
  starsEnabled,
} from './shootingStar'
import type { Rect } from './shootingStar'

describe('the timing (Figma note 202:940)', () => {
  it('the first star shoots at 0, as soon as the editor opens', () => {
    expect(FIRST_DELAY_MS).toBe(0)
    expect(starStartMs(0)).toBe(0)
  })

  it('the waits alternate 7 s, 5 s, 7 s, 5 s...', () => {
    expect([0, 1, 2, 3, 4, 5].map(gapAfterMs)).toEqual([7000, 5000, 7000, 5000, 7000, 5000])
    expect(GAP_LONG_MS).toBe(7000)
    expect(GAP_SHORT_MS).toBe(5000)
  })

  it('so the stars start at 0, 7, 12, 19, 24, 31 seconds', () => {
    expect([0, 1, 2, 3, 4, 5].map(starStartMs)).toEqual([0, 7000, 12000, 19000, 24000, 31000])
  })

  it('[PBT] the gap between two starts is always 7 s or 5 s, alternating, and two stars never overlap', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 500 }), (k) => {
        const gap = starStartMs(k + 1) - starStartMs(k)
        expect(gap).toBe(k % 2 === 0 ? 7000 : 5000)
        expect(gap).toBeGreaterThan(FLIGHT_MS)
        expect(gapAfterMs(k) + gapAfterMs(k + 1)).toBe(12000)
      }),
    )
  })

  it('a bad index counts as the first star', () => {
    expect(starStartMs(-3)).toBe(0)
    expect(gapAfterMs(-1)).toBe(7000)
    expect(starStartMs(1.9)).toBe(7000)
  })

  it('is off for reduced motion, on otherwise', () => {
    expect(starsEnabled(true)).toBe(false)
    expect(starsEnabled(false)).toBe(true)
  })

  it('a hidden tab pauses the wait: what is left is kept, never negative', () => {
    expect(remainingAfterPause(10_000, 4_000)).toBe(6_000)
    expect(remainingAfterPause(10_000, 12_000)).toBe(0)
  })

  it('a flight takes about 0.8 s', () => {
    expect(FLIGHT_MS).toBe(800)
  })
})

describe('the flight', () => {
  it('flies left and down, about 35 degrees below the horizontal', () => {
    expect(TRAVEL.dx).toBeLessThan(0)
    expect(TRAVEL.dy).toBeGreaterThan(0)
    expect((Math.atan2(TRAVEL.dy, -TRAVEL.dx) * 180) / Math.PI).toBeCloseTo(ANGLE_DEG, 6)
  })

  it('eases out: fast at first, slow at the end', () => {
    expect(flightFrame(0).progress).toBe(0)
    expect(flightFrame(1).progress).toBe(1)
    expect(flightFrame(0.25).progress).toBeGreaterThan(0.25 * 1.5)
    const first = flightFrame(0.1).progress - flightFrame(0).progress
    const last = flightFrame(1).progress - flightFrame(0.9).progress
    expect(first).toBeGreaterThan(last * 5)
  })

  it('the tail fades in first, then the whole star fades out at the end', () => {
    expect(flightFrame(0).tail).toBe(0)
    expect(flightFrame(0.35).tail).toBe(1)
    expect(flightFrame(0.5).opacity).toBe(1)
    expect(flightFrame(0.7).opacity).toBe(1)
    expect(flightFrame(1).opacity).toBe(0)
    expect(flightFrame(0.85).opacity).toBeGreaterThan(0)
    expect(flightFrame(0.85).opacity).toBeLessThan(1)
  })

  it('[PBT] progress and opacity stay between 0 and 1, progress never goes back, the tail never shrinks', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a]
        const x = flightFrame(lo)
        const y = flightFrame(hi)
        for (const f of [x, y]) for (const v of [f.progress, f.tail, f.opacity]) expect(v >= 0 && v <= 1).toBe(true)
        expect(y.progress).toBeGreaterThanOrEqual(x.progress - 1e-12)
        expect(y.tail).toBeGreaterThanOrEqual(x.tail - 1e-12)
        // after the tail is in, the opacity only falls
        if (lo >= 0.7) expect(y.opacity).toBeLessThanOrEqual(x.opacity + 1e-12)
      }),
    )
  })

  it('keyframes: from the start point, ending where the travel ends, fading to nothing', () => {
    const frames = flightKeyframes({ x: 700, y: 150 })
    expect(frames[0]?.offset).toBe(0)
    expect(frames[frames.length - 1]?.offset).toBe(1)
    expect(frames[0]?.transform).toContain(`translate(${700 - STAR_HEAD.x}px, ${150 - STAR_HEAD.y}px)`)
    expect(frames[0]?.transform).toContain(`rotate(-${ANGLE_DEG}deg) scale(-1, 1)`)
    expect(frames[frames.length - 1]?.opacity).toBe(0)
    expect(frames[0]?.opacity).toBe(1)
    // the tail starts hidden and is fully in by the middle of the flight
    expect(frames[0]?.clipPath).toBe(`inset(0 0 0 ${Math.round((STAR_HEAD.x / STAR_WIDTH) * 10000) / 100}%)`)
    expect(frames[frames.length - 1]?.clipPath).toBe('inset(0 0 0 0%)')
  })
})

describe('where the star flies: only open sky', () => {
  const RECT = (left: number, top: number, right: number, bottom: number): Rect => ({ left, top, right, bottom })
  // the layout of Figma frame 02 at 1440 wide
  const obstacles = [RECT(10, 10, 235, 523), RECT(1110, 10, 1430, 540), RECT(512, 10, 928, 78), RECT(391, 288, 1049, 681)]

  it('the box of a flight holds head and tail, from the start to the end', () => {
    const box = flightBox({ x: 800, y: 150 })
    expect(box.left).toBeCloseTo(800 + TRAVEL.dx, 6)
    expect(box.bottom).toBeCloseTo(150 + TRAVEL.dy, 6)
    expect(box.right).toBeGreaterThan(800)
    expect(box.top).toBeLessThan(150)
  })

  it('finds a start for the 1440 layout, in the sky, clear of the panels, the bar and the scene', () => {
    let n = 0
    const start = pickStart(() => ((n = (n * 9301 + 49297) % 233280), n / 233280) || 0.5, 1440, obstacles)
    expect(start).not.toBeNull()
    if (start) {
      expect(start.y).toBe(0)
      for (const box of flightTrack(start)) for (const o of obstacles) expect(rectsTouch(box, o)).toBe(false)
      expect(flightBox(start).bottom).toBeLessThanOrEqual(SKY_HEIGHT)
    }
  })

  it('starts only in the two open gaps of the 1440 layout, never over a panel or the top bar', () => {
    const xs = new Set<number>()
    for (let k = 0; k < 200; k++) {
      const s = pickStart(() => k / 200, 1440, obstacles)
      if (s) xs.add(s.x)
    }
    expect(xs.size).toBeGreaterThan(20)
    for (const x of xs) expect((x > 243 && x < 512) || (x > 928 && x < 1110)).toBe(true)
    expect([...xs].some((x) => x < 512)).toBe(true)
    expect([...xs].some((x) => x > 928)).toBe(true)
  })

  it('[PBT] any start it returns keeps the whole flight inside the window and the sky and clear of every obstacle (with a margin)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 900, max: 2200 }), fc.array(fc.double({ min: 0, max: 0.999999, noNaN: true }), { minLength: 1, maxLength: 60 }), (width, randoms) => {
        let i = 0
        const random = () => randoms[i++ % randoms.length] as number
        const start = pickStart(random, width, obstacles)
        if (!start) return
        expect(start.y).toBe(0)
        for (const box of flightTrack(start, 8)) for (const o of obstacles) expect(rectsTouch(box, o)).toBe(false)
        const plain = flightBox(start)
        expect(plain.left).toBeGreaterThanOrEqual(-1e-6)
        expect(plain.right).toBeLessThanOrEqual(width + 1e-6)
        expect(plain.bottom).toBeLessThanOrEqual(SKY_HEIGHT + 1e-6)
      }),
    )
  })

  it('[PBT] the start point varies: different random numbers give different places along the top edge', () => {
    const starts = new Set<string>()
    for (let k = 1; k <= 20; k++) {
      let n = k * 7919
      const random = () => ((n = (n * 1103515245 + 12345) % 2147483648), n / 2147483648)
      const s = pickStart(random, 1440, obstacles)
      if (s) starts.add(`${Math.round(s.x)},${Math.round(s.y)}`)
    }
    expect(starts.size).toBeGreaterThan(5)
  })

  it('gives up (null) when there is no room: a window too narrow, or the sky covered', () => {
    expect(pickStart(() => 0.5, 300, [])).toBeNull()
    expect(pickStart(() => 0.5, 1440, [RECT(0, 0, 1440, 280)])).toBeNull()
  })

  it('touching is strict: a box that only shares an edge does not touch', () => {
    expect(rectsTouch(RECT(0, 0, 10, 10), RECT(10, 0, 20, 10))).toBe(false)
    expect(rectsTouch(RECT(0, 0, 11, 10), RECT(10, 0, 20, 10))).toBe(true)
  })
})
