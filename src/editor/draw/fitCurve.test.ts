import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import type { Anchor, Point } from '../../engine'
import { FLATNESS, flatten, nearestOnPolyline, splitSegmentAt } from './bezier'
import { fitCurve, mergeSegments } from './fitCurve'
import { anchorsArb } from './testArbs'

const wobblyArc = (wobble = 3): Point[] =>
  Array.from({ length: 121 }, (_, k) => {
    const x = 10 + (k * 580) / 120
    const y = 300 - (1 - ((x - 300) / 290) ** 2) * 170 + (k % 2 === 0 ? wobble : -wobble)
    return { x, y }
  })

describe('fitCurve', () => {
  it('gives nothing for no points and one anchor for one point', () => {
    expect(fitCurve([], 2)).toEqual([])
    expect(fitCurve([{ x: 4, y: 5 }], 2)).toEqual([{ p: { x: 4, y: 5 }, smooth: false }])
  })

  it('a straight line is two anchors', () => {
    const line = Array.from({ length: 50 }, (_, k) => ({ x: k * 4, y: k * 2 }))
    const out = fitCurve(line, 2)
    expect(out).toHaveLength(2)
    expect(out[0].p).toEqual(line[0])
    expect(out[1].p).toEqual(line[49])
  })

  it('a shaky arc of 121 points becomes a handful of points (Figma 10b: 5)', () => {
    const arc = wobblyArc(2)
    const out = fitCurve(arc, 4)
    expect(out.length).toBeGreaterThanOrEqual(2)
    expect(out.length).toBeLessThanOrEqual(8)
    const flat = flatten(out, false)
    for (const p of arc) expect(nearestOnPolyline(flat, p)?.distance ?? 0).toBeLessThanOrEqual(4 + FLATNESS + 1e-6)
  })

  it('a wobble larger than half the tolerance still ends in a few points when the tolerance is generous', () => {
    expect(fitCurve(wobblyArc(3), 8).length).toBeLessThanOrEqual(4)
  })

  it('a sharp turn becomes a corner point', () => {
    const l: Point[] = [
      ...Array.from({ length: 20 }, (_, k) => ({ x: k * 10, y: 0 })),
      ...Array.from({ length: 20 }, (_, k) => ({ x: 190, y: (k + 1) * 10 })),
    ]
    const out = fitCurve(l, 2)
    expect(out.length).toBeLessThanOrEqual(4)
    expect(out.some((a) => a.p.x === 190 && a.p.y === 0 && !a.smooth)).toBe(true)
  })

  it('smooth joins have handles in line', () => {
    const out = fitCurve(wobblyArc(), 1)
    for (const a of out.slice(1, -1)) {
      if (!a.smooth || !a.in || !a.out) continue
      const cross = a.in.x * a.out.y - a.in.y * a.out.x
      expect(Math.abs(cross)).toBeLessThan(1e-6 * Math.hypot(a.in.x, a.in.y) * Math.hypot(a.out.x, a.out.y) + 1e-6)
    }
  })

  it('is deterministic', () => {
    expect(fitCurve(wobblyArc(), 3)).toEqual(fitCurve(wobblyArc(), 3))
  })

  it('handles a very long line without failing', () => {
    const long = Array.from({ length: 12000 }, (_, k) => ({ x: k / 10, y: Math.sin(k / 400) * 100 }))
    const out = fitCurve(long, 2)
    expect(out.length).toBeGreaterThan(1)
    expect(out.length).toBeLessThan(200)
  })

  it('[PBT] every point is within the tolerance of the fitted curve, the ends are exact, and anchors never outnumber points', () => {
    fc.assert(
      fc.property(anchorsArb, fc.integer({ min: 1, max: 6 }), (anchors, tol) => {
        const source = flatten(anchors, false, 0.1)
        // pick the points the way a mouse would: not every flat point
        const pts = source.filter((_, k) => k % 2 === 0 || k === source.length - 1)
        const out = fitCurve(pts, tol)
        const flat = flatten(out, false)
        expect(out[0].p).toEqual(pts[0])
        expect(out[out.length - 1].p).toEqual(pts[pts.length - 1])
        expect(out.length).toBeLessThanOrEqual(pts.length)
        for (const p of pts) expect(nearestOnPolyline(flat, p)?.distance ?? 0).toBeLessThanOrEqual(tol + FLATNESS + 1e-6)
      }),
      { numRuns: 40 },
    )
  })
})

describe('mergeSegments', () => {
  const corner = (x: number, y: number): Anchor => ({ p: { x, y }, smooth: false })

  it('two straight segments stay straight', () => {
    expect(mergeSegments(corner(0, 0), corner(5, 0), corner(10, 0))).toEqual({})
  })

  it('gives back the curve a split came from', () => {
    const a: Anchor = { p: { x: 0, y: 0 }, out: { x: 0, y: 100 }, smooth: true }
    const b: Anchor = { p: { x: 200, y: 0 }, in: { x: 0, y: 100 }, smooth: true }
    const { a: a2, m, b: b2 } = splitSegmentAt([a, b], false, 0, 0.4)
    const merged = mergeSegments(a2, m, b2)
    expect(merged.out?.x).toBeCloseTo(0, 1)
    expect(merged.out?.y).toBeCloseTo(100, 0)
    expect(merged.in?.y).toBeCloseTo(100, 0)
  })

  it('[PBT] split then merge gives back exactly the same handles when the segment had both handles', () => {
    fc.assert(
      fc.property(anchorsArb, fc.double({ min: 0.05, max: 0.95, noNaN: true }), (anchors, t) => {
        const pair = [anchors[0], anchors[1]]
        // both handles there and not zero length (a zero handle counts as no handle)
        fc.pre(!!pair[0].out && !!pair[1].in && Math.hypot(pair[0].out.x, pair[0].out.y) > 0 && Math.hypot(pair[1].in.x, pair[1].in.y) > 0)
        const { a, m, b } = splitSegmentAt(pair, false, 0, t)
        const merged = mergeSegments(a, m, b)
        expect(merged.out?.x).toBeCloseTo(pair[0].out?.x ?? 0, 6)
        expect(merged.out?.y).toBeCloseTo(pair[0].out?.y ?? 0, 6)
        expect(merged.in?.x).toBeCloseTo(pair[1].in?.x ?? 0, 6)
        expect(merged.in?.y).toBeCloseTo(pair[1].in?.y ?? 0, 6)
      }),
      { numRuns: 100 },
    )
  })

  it('[PBT] split then merge keeps the shape of the segment', () => {
    fc.assert(
      fc.property(anchorsArb, fc.double({ min: 0.2, max: 0.8, noNaN: true }), (anchors, t) => {
        const pair = [anchors[0], anchors[1]]
        // a real segment: far enough apart, and no handle longer than the segment (no loops) or tiny (a 1-unit handle only gives a direction), and handles point toward the other end
        const chord = Math.hypot(pair[1].p.x - pair[0].p.x, pair[1].p.y - pair[0].p.y)
        const dx = pair[1].p.x - pair[0].p.x
        const dy = pair[1].p.y - pair[0].p.y
        const forward = !pair[0].out || pair[0].out.x * dx + pair[0].out.y * dy > 0
        const backward = !pair[1].in || pair[1].in.x * -dx + pair[1].in.y * -dy > 0
        fc.pre(forward && backward)
        fc.pre(chord >= 50 && [pair[0].out, pair[1].in].every((h) => !h || (Math.hypot(h.x, h.y) <= chord && Math.hypot(h.x, h.y) >= 5)))
        const { a, m, b } = splitSegmentAt(pair, false, 0, t)
        const merged = mergeSegments(a, m, b)
        const back: Anchor[] = [
          { ...pair[0], out: merged.out },
          { ...pair[1], in: merged.in },
        ]
        if (!back[0].out) delete back[0].out
        if (!back[1].in) delete back[1].in
        const before = flatten(pair, false, 0.1)
        const after = flatten(back, false, 0.1)
        for (const p of before) expect(nearestOnPolyline(after, p)?.distance ?? 0).toBeLessThanOrEqual(Math.max(4, 0.2 * chord))
        for (const p of after) expect(nearestOnPolyline(before, p)?.distance ?? 0).toBeLessThanOrEqual(Math.max(4, 0.2 * chord))
      }),
      { numRuns: 60 },
    )
  })
})
