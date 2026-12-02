import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { NO_SPOT, SPOT_KINDS, spotAt, spotPeriod } from './spot'
import type { SpotMotion } from './spot'

const kinds = fc.constantFrom(...SPOT_KINDS)
const speeds = fc.constantFrom('slow' as const, 'normal' as const, 'fast' as const)
const strengths = fc.constantFrom('subtle' as const, 'normal' as const, 'strong' as const)
const spots = fc.record({ kind: kinds, speed: speeds, strength: strengths, direction: fc.constantFrom('right' as const, 'left' as const) })

describe('on the spot motion', () => {
  it('no motion means no change', () => {
    expect(spotAt(undefined, 1234)).toEqual(NO_SPOT)
    expect(spotAt({ kind: 'nope' } as unknown as SpotMotion, 1234)).toEqual(NO_SPOT)
  })

  it('[PBT] starts from rest: at 0 s nothing has moved yet', () => {
    fc.assert(
      fc.property(spots, fc.double({ min: 10, max: 500, noNaN: true }), (spot, h) => {
        const s = spotAt(spot, 0, 6000, h)
        expect(s.dx).toBe(0)
        expect(Math.abs(s.dy)).toBeLessThan(1e-9)
        expect(Math.abs(s.angle)).toBeLessThan(1e-9)
        expect(Math.abs(s.scale - 1)).toBeLessThan(1e-9)
      }),
    )
  })

  it('[PBT] a scene of known length holds a whole number of loops, so a looping video has no jump', () => {
    fc.assert(
      fc.property(spots, fc.double({ min: 3, max: 10, noNaN: true }), (spot, seconds) => {
        const loops = seconds / spotPeriod(spot, seconds)
        expect(Math.abs(loops - Math.round(loops))).toBeLessThan(1e-9)
        const end = spotAt(spot, seconds * 1000 - 1e-6, seconds * 1000, 200)
        const start = spotAt(spot, 0, seconds * 1000, 200)
        expect(Math.abs(Math.sin(end.angle) - Math.sin(start.angle))).toBeLessThan(1e-4)
        expect(Math.abs(end.scale - start.scale)).toBeLessThan(1e-4)
        expect(Math.abs(end.dy - start.dy)).toBeLessThan(1e-3)
      }),
    )
  })

  it('[PBT] stays inside its strength: breathe 4-14%, sway 4-14 degrees, bob a share of the height', () => {
    fc.assert(
      fc.property(spots, fc.double({ min: 0, max: 20000, noNaN: true }), fc.double({ min: 10, max: 800, noNaN: true }), (spot, t, h) => {
        const s = spotAt(spot, t, 6000, h)
        expect(Math.abs(s.scale - 1)).toBeLessThanOrEqual(0.14 + 1e-9)
        if (spot.kind === 'sway') expect(Math.abs(s.angle)).toBeLessThanOrEqual((14 * Math.PI) / 180 + 1e-9)
        expect(Math.abs(s.dy)).toBeLessThanOrEqual(0.2 * h + 1e-9)
        expect(s.dx).toBe(0)
      }),
    )
  })

  it('spin turns right by default and left when asked', () => {
    const right = spotAt({ kind: 'spin', speed: 'normal' }, 1000)
    const left = spotAt({ kind: 'spin', speed: 'normal', direction: 'left' }, 1000)
    expect(right.angle).toBeGreaterThan(0)
    expect(left.angle).toBeCloseTo(-right.angle)
  })

  it('faster is quicker', () => {
    expect(spotPeriod({ kind: 'breathe', speed: 'fast' })).toBeLessThan(spotPeriod({ kind: 'breathe', speed: 'slow' }))
    expect(spotPeriod({ kind: 'spin', speed: 'fast' })).toBeLessThan(spotPeriod({ kind: 'spin' }))
  })
})
