import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { angleAt, pointAt, preparePath } from './path'
import type { Point } from './types'

const coord = fc.integer({ min: -1000, max: 1000 })
const pointArb: fc.Arbitrary<Point> = fc.record({ x: coord, y: coord })
const polyline = fc.array(pointArb, { minLength: 2, maxLength: 12 })
const frac = fc.double({ min: 0, max: 1, noNaN: true })

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

function distanceToPolyline(p: Point, pts: Point[]): number {
  let best = Infinity
  for (let k = 0; k + 1 < pts.length; k++) best = Math.min(best, distanceToSegment(p, pts[k], pts[k + 1]))
  return best
}

describe('preparePath', () => {
  it('builds cumulative lengths once', () => {
    const p = preparePath([{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 3, y: 10 }])
    expect(Array.from(p.cumulative)).toEqual([0, 5, 11])
    expect(p.total).toBe(11)
  })
})

describe('pointAt', () => {
  const line = preparePath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }])

  it('finds points at known fractions', () => {
    expect(pointAt(line, 0)).toEqual({ x: 0, y: 0 })
    expect(pointAt(line, 0.25)).toEqual({ x: 5, y: 0 })
    expect(pointAt(line, 0.5)).toEqual({ x: 10, y: 0 })
    expect(pointAt(line, 0.75)).toEqual({ x: 10, y: 5 })
    expect(pointAt(line, 1)).toEqual({ x: 10, y: 10 })
  })

  it('clamps f outside 0-1 and treats NaN as 0', () => {
    expect(pointAt(line, -3)).toEqual({ x: 0, y: 0 })
    expect(pointAt(line, 7)).toEqual({ x: 10, y: 10 })
    expect(pointAt(line, Number.NaN)).toEqual({ x: 0, y: 0 })
  })

  it('does not throw on empty, single-point and zero-length paths', () => {
    expect(pointAt(preparePath([]), 0.5)).toEqual({ x: 0, y: 0 })
    expect(pointAt(preparePath([{ x: 4, y: 5 }]), 0.5)).toEqual({ x: 4, y: 5 })
    expect(pointAt(preparePath([{ x: 4, y: 5 }, { x: 4, y: 5 }]), 0.5)).toEqual({ x: 4, y: 5 })
  })

  it('skips repeated points', () => {
    const p = preparePath([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }])
    expect(pointAt(p, 0.5)).toEqual({ x: 5, y: 0 })
  })

  it('[PBT] stays on the path', () => {
    fc.assert(
      fc.property(polyline, frac, (pts, f) => {
        const p = preparePath(pts)
        return distanceToPolyline(pointAt(p, f), pts) < 1e-6
      }),
    )
  })

  it('[PBT] f=0 is the start and f=1 is the end', () => {
    fc.assert(
      fc.property(polyline, (pts) => {
        const p = preparePath(pts)
        expect(pointAt(p, 0)).toEqual(pts[0])
        expect(pointAt(p, 1)).toEqual(pts[pts.length - 1])
      }),
    )
  })

  it('[PBT] distance travelled grows evenly with f (never faster than total x df)', () => {
    fc.assert(
      fc.property(polyline, frac, frac, (pts, a, b) => {
        const p = preparePath(pts)
        const [lo, hi] = a <= b ? [a, b] : [b, a]
        const pa = pointAt(p, lo)
        const pb = pointAt(p, hi)
        return Math.hypot(pb.x - pa.x, pb.y - pa.y) <= (hi - lo) * p.total + 1e-6
      }),
    )
  })

  it('[PBT] total length equals the sum of the segments', () => {
    fc.assert(
      fc.property(polyline, (pts) => {
        let sum = 0
        for (let k = 1; k < pts.length; k++) sum += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y)
        return Math.abs(preparePath(pts).total - sum) < 1e-6
      }),
    )
  })
})

describe('angleAt', () => {
  const corner = preparePath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }])

  it('points along the current segment', () => {
    expect(angleAt(corner, 0.1)).toBeCloseTo(0)
    expect(angleAt(corner, 0.8)).toBeCloseTo(Math.PI / 2)
  })

  it('uses the last segment at the end and the first segment at the start', () => {
    expect(angleAt(corner, 1)).toBeCloseTo(Math.PI / 2)
    expect(Math.abs(angleAt(corner, 0, -1))).toBeCloseTo(Math.PI) // looking back along the first segment
  })

  it('turns around on a backward leg', () => {
    expect(angleAt(corner, 0.8, -1)).toBeCloseTo(-Math.PI / 2)
  })

  it('returns 0 on degenerate paths', () => {
    expect(angleAt(preparePath([]), 0.5)).toBe(0)
    expect(angleAt(preparePath([{ x: 1, y: 1 }]), 0.5)).toBe(0)
  })

  it('skips repeated points at the ends', () => {
    const p = preparePath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 0 }])
    expect(angleAt(p, 1)).toBeCloseTo(0)
  })

  it('[PBT] on a straight line the angle is the line angle (either direction)', () => {
    fc.assert(
      fc.property(pointArb, pointArb, frac, fc.constantFrom<1 | -1>(1, -1), (a, b, f, dir) => {
        fc.pre(a.x !== b.x || a.y !== b.y)
        const angle = angleAt(preparePath([a, b]), f, dir)
        const want = Math.atan2(dir * (b.y - a.y), dir * (b.x - a.x))
        return Math.abs(Math.cos(angle) - Math.cos(want)) < 1e-9 && Math.abs(Math.sin(angle) - Math.sin(want)) < 1e-9
      }),
    )
  })
})
