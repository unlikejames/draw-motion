import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { ALL_FEELS, applyFeel, bounce, glide, steady, zip } from './feels'
import type { Feel } from './types'

const feelArb = fc.constantFrom<Feel>(...ALL_FEELS)
const frac = fc.double({ min: 0, max: 1, noNaN: true })

describe('feels (known values)', () => {
  it('glide is slow at the ends and 0.5 in the middle', () => {
    expect(glide(0.5)).toBeCloseTo(0.5)
    expect(glide(0.1)).toBeLessThan(0.1)
    expect(glide(0.9)).toBeGreaterThan(0.9)
  })

  it('zip is ahead of a straight line early on', () => {
    expect(zip(0.2)).toBeGreaterThan(0.2)
    expect(zip(0.5)).toBeCloseTo(0.9375)
  })

  it('steady is a straight line: q maps to q exactly', () => {
    for (const q of [0, 0.1, 0.25, 0.5, 0.75, 0.999, 1]) expect(steady(q)).toBe(q)
    expect(applyFeel('steady', 0.3)).toBe(0.3)
  })

  it('bounce lands, rebounds a little, and settles at 1', () => {
    const landing = 1 / 2.75
    expect(bounce(landing - 0.001)).toBeGreaterThan(0.99)
    expect(bounce(landing + 0.05)).toBeLessThan(0.9) // bounced back
    expect(bounce(1)).toBe(1)
  })

  it('bounce actually goes backwards at some point', () => {
    let went = false
    let prev = 0
    for (let k = 1; k <= 1000; k++) {
      const v = bounce(k / 1000)
      if (v < prev) went = true
      prev = v
    }
    expect(went).toBe(true)
  })

  it('treats out-of-range and NaN input safely', () => {
    for (const feel of ALL_FEELS) {
      expect(applyFeel(feel, -5)).toBe(0)
      expect(applyFeel(feel, 5)).toBe(1)
      expect(applyFeel(feel, Number.NaN)).toBe(0)
    }
  })
})

describe('feels (properties)', () => {
  it('[PBT] steady maps every q in 0-1 to q exactly', () => {
    fc.assert(fc.property(frac, (q) => applyFeel('steady', q) === q))
  })

  it('[PBT] every feel stays within 0-1', () => {
    fc.assert(fc.property(feelArb, frac, (feel, q) => {
      const v = applyFeel(feel, q)
      return v >= 0 && v <= 1
    }))
  })

  it('[PBT] every feel maps 0 to 0 and 1 to 1', () => {
    fc.assert(fc.property(feelArb, (feel) => applyFeel(feel, 0) === 0 && applyFeel(feel, 1) === 1))
  })

  it('[PBT] glide, zip and steady never go backwards', () => {
    fc.assert(
      fc.property(fc.constantFrom<Feel>('glide', 'zip', 'steady'), frac, frac, (feel, a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a]
        return applyFeel(feel, lo) <= applyFeel(feel, hi) + 1e-12
      }),
    )
  })
})
