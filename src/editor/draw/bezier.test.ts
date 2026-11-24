import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import type { Anchor } from '../../engine'
import { FLATNESS, cubicAt, flatten, nearestOnCurve, nearestOnPolyline, segmentCubic, splitSegmentAt } from './bezier'
import { anchorsArb, pointArb } from './testArbs'

const corner = (x: number, y: number): Anchor => ({ p: { x, y }, smooth: false })

/** Distance from a point to a polyline. */
function distToPolyline(points: readonly { x: number; y: number }[], p: { x: number; y: number }): number {
  return nearestOnPolyline(points, p)?.distance ?? Infinity
}

describe('flatten', () => {
  it('gives nothing for no anchors and the point for one', () => {
    expect(flatten([], false)).toEqual([])
    expect(flatten([corner(3, 4)], false)).toEqual([{ x: 3, y: 4 }])
  })

  it('joins corner points with straight lines', () => {
    expect(flatten([corner(0, 0), corner(10, 0), corner(10, 10)], false)).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ])
  })

  it('a closed path ends where it starts', () => {
    const pts = flatten([corner(0, 0), corner(10, 0), corner(10, 10)], true)
    expect(pts[pts.length - 1]).toEqual({ x: 0, y: 0 })
    expect(pts).toHaveLength(4)
  })

  it('bends the line when there are handles', () => {
    const pts = flatten([{ p: { x: 0, y: 0 }, out: { x: 0, y: 100 }, smooth: true }, { p: { x: 100, y: 0 }, in: { x: 0, y: 100 }, smooth: true }], false)
    expect(pts.length).toBeGreaterThan(5)
    expect(Math.max(...pts.map((p) => p.y))).toBeGreaterThan(50)
  })

  it('[PBT] starts and ends at the anchors, has no equal neighbours, and a closed path ends at its start', () => {
    fc.assert(
      fc.property(anchorsArb, fc.boolean(), (anchors, closed) => {
        const pts = flatten(anchors, closed)
        expect(pts[0]).toEqual(anchors[0].p)
        expect(pts[pts.length - 1]).toEqual(closed ? anchors[0].p : anchors[anchors.length - 1].p)
        for (let k = 1; k < pts.length; k++) expect(pts[k].x !== pts[k - 1].x || pts[k].y !== pts[k - 1].y).toBe(true)
      }),
    )
  })

  it('[PBT] every point of the true curve is within the flatness of the flat line', () => {
    fc.assert(
      fc.property(anchorsArb, fc.boolean(), (anchors, closed) => {
        const pts = flatten(anchors, closed)
        const segments = closed ? anchors.length : anchors.length - 1
        for (let i = 0; i < segments; i++) {
          const c = segmentCubic(anchors, i, closed)
          for (let k = 0; k <= 10; k++) expect(distToPolyline(pts, cubicAt(c, k / 10))).toBeLessThanOrEqual(FLATNESS + 1e-6)
        }
      }),
      { numRuns: 60 },
    )
  })

  it('is deterministic', () => {
    fc.assert(fc.property(anchorsArb, (anchors) => {
        expect(flatten(anchors, false)).toEqual(flatten(anchors, false))
      }), { numRuns: 20 })
  })
})

describe('splitSegmentAt', () => {
  it('splitting a straight segment adds a corner point with no handles', () => {
    const anchors = [corner(0, 0), corner(10, 0)]
    const { a, m, b } = splitSegmentAt(anchors, false, 0, 0.5)
    expect(m).toEqual({ p: { x: 5, y: 0 }, smooth: false })
    expect(a.out).toBeUndefined()
    expect(b.in).toBeUndefined()
  })

  it('[PBT] the shape does not change when a segment is split', () => {
    fc.assert(
      fc.property(anchorsArb, fc.boolean(), fc.double({ min: 0.05, max: 0.95, noNaN: true }), fc.nat(), (anchors, closed, t, pick) => {
        const segments = closed ? anchors.length : anchors.length - 1
        const segment = pick % segments
        const { a, m, b } = splitSegmentAt(anchors, closed, segment, t)
        const next = [...anchors]
        next[segment] = a
        next.splice(segment + 1, 0, m)
        if (closed && segment === anchors.length - 1) next[0] = b
        else next[segment + 2] = b
        const before = flatten(anchors, closed)
        const after = flatten(next, closed)
        for (const p of before) expect(distToPolyline(after, p)).toBeLessThanOrEqual(2 * FLATNESS + 1e-6)
        for (const p of after) expect(distToPolyline(before, p)).toBeLessThanOrEqual(2 * FLATNESS + 1e-6)
      }),
      { numRuns: 60 },
    )
  })
})

describe('nearestOnPolyline', () => {
  it('finds the fraction of the length (what a pause point stores)', () => {
    const r = nearestOnPolyline([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], { x: 100, y: 50 })
    expect(r?.at).toBeCloseTo(0.75, 9)
    expect(r?.distance).toBe(0)
  })

  it('handles empty and single-point lines', () => {
    expect(nearestOnPolyline([], { x: 0, y: 0 })).toBeNull()
    expect(nearestOnPolyline([{ x: 1, y: 1 }], { x: 4, y: 5 })?.distance).toBe(5)
  })

  it('[PBT] at is in 0-1 and no sampled point of the line is closer', () => {
    fc.assert(
      fc.property(fc.array(pointArb, { minLength: 2, maxLength: 8 }), pointArb, (points, p) => {
        const r = nearestOnPolyline(points, p)
        expect(r).not.toBeNull()
        if (!r) return
        expect(r.at).toBeGreaterThanOrEqual(0)
        expect(r.at).toBeLessThanOrEqual(1)
        for (const q of points) expect(r.distance).toBeLessThanOrEqual(Math.hypot(p.x - q.x, p.y - q.y) + 1e-9)
      }),
    )
  })
})

describe('nearestOnCurve', () => {
  it('finds the middle of a straight segment', () => {
    const r = nearestOnCurve([corner(0, 0), corner(100, 0)], false, { x: 50, y: 20 })
    expect(r?.segment).toBe(0)
    expect(r?.t).toBeCloseTo(0.5, 4)
    expect(r?.distance).toBeCloseTo(20, 6)
  })

  it('returns null for fewer than two anchors', () => {
    expect(nearestOnCurve([corner(0, 0)], false, { x: 1, y: 1 })).toBeNull()
  })

  it('[PBT] is never farther than any sampled point of the curve', () => {
    fc.assert(
      fc.property(anchorsArb, fc.boolean(), pointArb, (anchors, closed, p) => {
        const r = nearestOnCurve(anchors, closed, p)
        expect(r).not.toBeNull()
        if (!r) return
        const segments = closed ? anchors.length : anchors.length - 1
        for (let i = 0; i < segments; i++) {
          const c = segmentCubic(anchors, i, closed)
          for (let k = 0; k <= 8; k++) {
            const q = cubicAt(c, k / 8)
            expect(r.distance).toBeLessThanOrEqual(Math.hypot(p.x - q.x, p.y - q.y) + 1e-6)
          }
        }
      }),
      { numRuns: 60 },
    )
  })
})
