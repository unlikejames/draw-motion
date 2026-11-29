import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { REVEALS, appearanceAt, easeOut, easeOutBack, hasAppearance } from './appearance'
import type { Appearance } from './appearance'

const reveal = fc.constantFrom(...REVEALS)
const appearance: fc.Arbitrary<Appearance> = fc.record(
  {
    startAt: fc.double({ min: 0, max: 8, noNaN: true }),
    endAt: fc.double({ min: 0, max: 10, noNaN: true }),
    enter: reveal,
    enterDuration: fc.double({ min: 0.15, max: 0.8, noNaN: true }),
    exit: reveal,
    exitDuration: fc.double({ min: 0.15, max: 0.8, noNaN: true }),
    scaleFrom: fc.double({ min: 0.2, max: 3, noNaN: true }),
    scaleTo: fc.double({ min: 0.2, max: 3, noNaN: true }),
    opacityFrom: fc.double({ min: 0, max: 1, noNaN: true }),
    opacityTo: fc.double({ min: 0, max: 1, noNaN: true }),
  },
  { requiredKeys: [] },
)

describe('appearanceAt', () => {
  it('no look at all: always there, as before', () => {
    expect(appearanceAt(undefined, 5000)).toEqual({ visible: true, opacity: 1, scale: 1, wipe: { left: 1, up: 1 } })
    expect(hasAppearance(undefined)).toBe(false)
    expect(hasAppearance({})).toBe(false)
    expect(hasAppearance({ enter: 'fade' })).toBe(true)
  })

  it('is not drawn before startAt and is gone from endAt', () => {
    const a: Appearance = { startAt: 1, endAt: 3 }
    expect(appearanceAt(a, 999).visible).toBe(false)
    expect(appearanceAt(a, 1000).visible).toBe(true)
    expect(appearanceAt(a, 2999).visible).toBe(true)
    expect(appearanceAt(a, 3000).visible).toBe(false)
  })

  it('without endAt it stays to the end of the scene', () => {
    expect(appearanceAt({ startAt: 1 }, 5900, 6000).visible).toBe(true)
    expect(appearanceAt({ startAt: 1 }, 6000, 6000).visible).toBe(false)
  })

  it('fade in: opacity runs 0 to 1 over the enter time; pop grows from nothing and lands on 1', () => {
    const fade: Appearance = { startAt: 0, endAt: 4, enter: 'fade', enterDuration: 0.5 }
    expect(appearanceAt(fade, 0).opacity).toBe(0)
    expect(appearanceAt(fade, 250).opacity).toBeGreaterThan(0.5)
    expect(appearanceAt(fade, 500).opacity).toBe(1)
    const pop: Appearance = { startAt: 0, endAt: 4, enter: 'pop', enterDuration: 0.4 }
    expect(appearanceAt(pop, 0).scale).toBe(0)
    expect(appearanceAt(pop, 400).scale).toBe(1)
    expect(Math.max(...[50, 100, 150, 200, 250, 300, 350].map((t) => appearanceAt(pop, t).scale))).toBeGreaterThan(1) // a small overshoot
  })

  it('wipes show a share of the object that grows from the left or from the bottom', () => {
    const left = appearanceAt({ startAt: 0, endAt: 4, enter: 'wipe-left', enterDuration: 0.4 }, 100)
    expect(left.wipe.left).toBeGreaterThan(0)
    expect(left.wipe.left).toBeLessThan(1)
    expect(left.wipe.up).toBe(1)
    expect(appearanceAt({ startAt: 0, endAt: 4, enter: 'wipe-up', enterDuration: 0.4 }, 0).wipe.up).toBe(0)
  })

  it('the exit mirrors the enter and ends at nothing', () => {
    const a: Appearance = { startAt: 0, endAt: 2, exit: 'fade', exitDuration: 0.4 }
    expect(appearanceAt(a, 1000).opacity).toBe(1)
    expect(appearanceAt(a, 1999).opacity).toBeLessThan(0.05)
  })

  it('scale and opacity change over its run, linearly', () => {
    const a: Appearance = { startAt: 0, endAt: 4, scaleFrom: 0.5, scaleTo: 1.5, opacityFrom: 0.2, opacityTo: 1 }
    expect(appearanceAt(a, 0).scale).toBeCloseTo(0.5, 6)
    expect(appearanceAt(a, 2000).scale).toBeCloseTo(1, 6)
    expect(appearanceAt(a, 2000).opacity).toBeCloseTo(0.6, 6)
    expect(appearanceAt(a, 3999).scale).toBeCloseTo(1.5, 2)
  })

  it('easing: ease-out runs 0 to 1; ease-out-back lands on 1', () => {
    expect([easeOut(0), easeOut(1), easeOut(-3), easeOut(9)]).toEqual([0, 1, 0, 1])
    expect(easeOutBack(0)).toBeCloseTo(0, 9)
    expect(easeOutBack(1)).toBeCloseTo(1, 9)
  })

  it('[PBT] always a drawable state: opacity 0-1, scale 0 or more, wipes 0-1, never NaN', () => {
    fc.assert(
      fc.property(appearance, fc.double({ min: -1000, max: 20000, noNaN: true }), fc.double({ min: 1000, max: 12000, noNaN: true }), (a, t, scene) => {
        const s = appearanceAt(a, t, scene)
        for (const v of [s.opacity, s.scale, s.wipe.left, s.wipe.up]) expect(Number.isFinite(v)).toBe(true)
        expect(s.opacity).toBeGreaterThanOrEqual(0)
        expect(s.opacity).toBeLessThanOrEqual(1)
        expect(s.scale).toBeGreaterThanOrEqual(0)
        for (const w of [s.wipe.left, s.wipe.up]) {
          expect(w).toBeGreaterThanOrEqual(0)
          expect(w).toBeLessThanOrEqual(1)
        }
      }),
      { numRuns: 300 },
    )
  })

  it('[PBT] the same time gives the same state (a frame is the same in preview and export)', () => {
    fc.assert(
      fc.property(appearance, fc.double({ min: 0, max: 12000, noNaN: true }), (a, t) => {
        expect(appearanceAt(a, t, 8000)).toEqual(appearanceAt({ ...a }, t, 8000))
      }),
      { numRuns: 100 },
    )
  })

  it('[PBT] nothing is drawn before it starts or once it ends', () => {
    fc.assert(
      fc.property(appearance, (a) => {
        const start = Math.max(0, a.startAt ?? 0)
        const end = Math.max(start, a.endAt ?? 8)
        if (start > 0.01) expect(appearanceAt(a, (start - 0.01) * 1000, 8000).visible).toBe(false)
        expect(appearanceAt(a, end * 1000 + 1, 8000).visible).toBe(false)
      }),
      { numRuns: 100 },
    )
  })
})
