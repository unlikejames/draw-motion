import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { cutCorners, dedupe, lineLength, simplify, smoothFreehand, straightLine } from './smoothFreehand'
import { nearestOnPolyline } from './bezier'
import { pointArb } from './testArbs'

const lineArb = fc.array(pointArb, { minLength: 2, maxLength: 60 })

describe('dedupe', () => {
  it('drops equal neighbours only', () => {
    expect(dedupe([{ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 1, y: 1 }])).toEqual([{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 1, y: 1 }])
  })
})

describe('simplify', () => {
  it('turns a straight run of points into its two ends', () => {
    const pts = Array.from({ length: 30 }, (_, k) => ({ x: k * 3, y: k * 3 }))
    expect(simplify(pts, 0.5)).toEqual([pts[0], pts[29]])
  })

  it('keeps a real corner', () => {
    const out = simplify([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 100, y: 100 }], 1)
    expect(out).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }])
  })

  it('handles 0, 1 and 2 points', () => {
    expect(simplify([], 1)).toEqual([])
    expect(simplify([{ x: 1, y: 1 }], 1)).toEqual([{ x: 1, y: 1 }])
    expect(simplify([{ x: 1, y: 1 }, { x: 2, y: 2 }], 1)).toHaveLength(2)
  })

  it('does not overflow the stack on a very long drag', () => {
    const pts = Array.from({ length: 20000 }, (_, k) => ({ x: k, y: Math.sin(k / 50) * 40 }))
    expect(simplify(pts, 1).length).toBeLessThan(pts.length)
  })

  it('[PBT] keeps the ends and every dropped point is within the tolerance of the result', () => {
    fc.assert(
      fc.property(lineArb, fc.double({ min: 0.5, max: 20, noNaN: true }), (points, tol) => {
        const out = simplify(points, tol)
        const clean = dedupe(points)
        expect(out[0]).toEqual(clean[0])
        expect(out[out.length - 1]).toEqual(clean[clean.length - 1])
        expect(out.length).toBeLessThanOrEqual(clean.length)
        for (const p of clean) expect(nearestOnPolyline(out, p)?.distance ?? 0).toBeLessThanOrEqual(tol + 1e-6)
      }),
    )
  })
})

describe('cutCorners', () => {
  it('leaves one or two points alone', () => {
    expect(cutCorners([{ x: 0, y: 0 }, { x: 4, y: 4 }])).toEqual([{ x: 0, y: 0 }, { x: 4, y: 4 }])
  })

  it('[PBT] keeps the first and last point and stays inside the box of the input', () => {
    fc.assert(
      fc.property(lineArb, (points) => {
        const out = cutCorners(points, 2)
        expect(out[0]).toEqual(points[0])
        expect(out[out.length - 1]).toEqual(points[points.length - 1])
        const xs = points.map((p) => p.x)
        const ys = points.map((p) => p.y)
        for (const p of out) {
          expect(p.x).toBeGreaterThanOrEqual(Math.min(...xs) - 1e-9)
          expect(p.x).toBeLessThanOrEqual(Math.max(...xs) + 1e-9)
          expect(p.y).toBeGreaterThanOrEqual(Math.min(...ys) - 1e-9)
          expect(p.y).toBeLessThanOrEqual(Math.max(...ys) + 1e-9)
        }
      }),
    )
  })
})

describe('smoothFreehand', () => {
  it('[PBT] keeps the start and end exactly and is deterministic', () => {
    fc.assert(
      fc.property(lineArb, (points) => {
        const clean = dedupe(points)
        const out = smoothFreehand(points, 2)
        expect(out[0]).toEqual(clean[0])
        expect(out[out.length - 1]).toEqual(clean[clean.length - 1])
        expect(smoothFreehand(points, 2)).toEqual(out)
      }),
    )
  })

  it('a straight input stays straight', () => {
    const pts = Array.from({ length: 40 }, (_, k) => ({ x: k * 5, y: k * 2 }))
    for (const p of smoothFreehand(pts, 1)) expect(p.y).toBeCloseTo(p.x * 0.4, 9)
  })

  it('removes wobble: the zigzag of a noisy arc turns much more gently after smoothing', () => {
    const arc = Array.from({ length: 121 }, (_, k) => ({ x: k * 5, y: 200 - 0.0008 * (k * 5 - 300) ** 2 + (k % 2 === 0 ? 3 : -3) }))
    const turn = (pts: { x: number; y: number }[]) => {
      const turns = pts.slice(2).map((p, k) => Math.abs(Math.atan2(p.y - pts[k + 1].y, p.x - pts[k + 1].x) - Math.atan2(pts[k + 1].y - pts[k].y, pts[k + 1].x - pts[k].x)))
      return turns.reduce((sum, t) => sum + t, 0) / turns.length
    }
    expect(turn(smoothFreehand(arc, 4))).toBeLessThan(turn(arc) / 3)
  })

  it('[PBT] the smoothed line stays near the raw line (within the tolerance plus a quarter of the longest kept step)', () => {
    fc.assert(
      fc.property(lineArb, (points) => {
        const tol = 3
        const simple = simplify(points, tol)
        const longest = Math.max(...simple.slice(1).map((p, k) => Math.hypot(p.x - simple[k].x, p.y - simple[k].y)), 0)
        const out = smoothFreehand(points, tol)
        for (const p of dedupe(points)) expect(nearestOnPolyline(out, p)?.distance ?? 0).toBeLessThanOrEqual(tol + 0.25 * longest + 1e-6)
      }),
    )
  })
})

describe('straightLine', () => {
  it('is the start and the end, or one point when they are the same', () => {
    expect(straightLine({ x: 0, y: 0 }, { x: 5, y: 5 })).toEqual([{ x: 0, y: 0 }, { x: 5, y: 5 }])
    expect(straightLine({ x: 1, y: 1 }, { x: 1, y: 1 })).toEqual([{ x: 1, y: 1 }])
  })

  it('turns the line to the nearest 45 degrees', () => {
    expect(straightLine({ x: 0, y: 0 }, { x: 100, y: 8 })).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }])
    expect(straightLine({ x: 0, y: 0 }, { x: 6, y: -90 })).toEqual([{ x: 0, y: 0 }, { x: 0, y: -90 }])
    const [, end] = straightLine({ x: 0, y: 0 }, { x: 50, y: 46 })
    expect(Math.abs((end?.x ?? 0) - (end?.y ?? 1))).toBeLessThan(1e-6)
  })

  it('lineLength adds the pieces', () => {
    expect(lineLength([{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 3, y: 8 }])).toBe(9)
  })
})
