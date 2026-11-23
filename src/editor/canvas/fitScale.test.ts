import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { clientToScene, fitScale, sceneToClient } from './fitScale'

const dim = fc.integer({ min: 1, max: 4000 })

describe('fitScale', () => {
  it('shrinks a Reel scene to fit and leaves a small scene at full size', () => {
    expect(fitScale({ width: 1080, height: 1920 }, { width: 760, height: 540 })).toBeCloseTo(540 / 1920)
    expect(fitScale({ width: 658, height: 370 }, { width: 760, height: 540 })).toBe(1)
  })

  it('falls back to 1 for sizes that make no sense', () => {
    expect(fitScale({ width: 0, height: 10 }, { width: 100, height: 100 })).toBe(1)
    expect(fitScale({ width: 10, height: 10 }, { width: -1, height: 100 })).toBe(1)
  })

  it('[PBT] keeps the proportions, stays inside the box and never exceeds 1', () => {
    fc.assert(
      fc.property(dim, dim, dim, dim, (sw, sh, bw, bh) => {
        const s = fitScale({ width: sw, height: sh }, { width: bw, height: bh })
        expect(s).toBeGreaterThan(0)
        expect(s).toBeLessThanOrEqual(1)
        expect(sw * s).toBeLessThanOrEqual(bw + 1e-9)
        expect(sh * s).toBeLessThanOrEqual(bh + 1e-9)
        // It fills the box in at least one direction, unless the scene is already smaller than the box.
        if (s < 1) expect(Math.max(sw * s - bw, sh * s - bh) > -1e-9 || Math.abs(sw * s - bw) < 1e-9 || Math.abs(sh * s - bh) < 1e-9).toBe(true)
      }),
    )
  })

  it('[PBT] a click position maps back to the scene position within a pixel', () => {
    fc.assert(
      fc.property(
        fc.record({ x: fc.double({ min: 0, max: 1080, noNaN: true }), y: fc.double({ min: 0, max: 1920, noNaN: true }) }),
        fc.record({ x: fc.double({ min: 0, max: 800, noNaN: true }), y: fc.double({ min: 0, max: 600, noNaN: true }) }),
        fc.double({ min: 0.1, max: 1, noNaN: true }),
        (point, origin, scale) => {
          const back = clientToScene(sceneToClient(point, origin, scale), origin, scale)
          expect(Math.abs(back.x - point.x)).toBeLessThan(1)
          expect(Math.abs(back.y - point.y)).toBeLessThan(1)
        },
      ),
    )
  })
})
