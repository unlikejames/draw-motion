import { describe, expect, it } from 'vitest'
import { middleSizeAt } from './renderScene'

describe('bigger in the middle (James, 2026-12-04)', () => {
  it('is its full middle size at the centre and its own size at the edges', () => {
    expect(middleSizeAt(1.6, 540, 1080)).toBeCloseTo(1.6)
    expect(middleSizeAt(1.6, 0, 1080)).toBeCloseTo(1)
    expect(middleSizeAt(1.6, 1080, 1080)).toBeCloseTo(1)
    expect(middleSizeAt(1.6, -300, 1080)).toBeCloseTo(1)
  })
  it('grows on the way in and shrinks on the way out, the same both sides', () => {
    const a = middleSizeAt(1.6, 270, 1080)
    expect(a).toBeGreaterThan(1)
    expect(a).toBeLessThan(1.6)
    expect(middleSizeAt(1.6, 810, 1080)).toBeCloseTo(a)
  })
  it('does nothing when off', () => {
    expect(middleSizeAt(1, 540, 1080)).toBe(1)
  })
})
