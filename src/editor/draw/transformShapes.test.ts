import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { makePath } from '../../engine/testHelpers'
import type { Path } from '../../engine'
import type { Scene } from '../../render/scene'
import { FLATNESS, flatten } from './bezier'
import { withCurve } from './anchorEdits'
import { MIN_PATH_SIZE, boundsOf, movePathFrom, resizePathFrom, scalePath, translatePath } from './transformPath'
import { ARC_HEIGHT, PRESET_KINDS, shapeCurve, shapeForScene } from './shapes'
import type { ShapeKind } from './shapes'
import { anchorsArb } from './testArbs'

const curvePath = (anchors: Parameters<typeof withCurve>[1], closed = false): Path =>
  withCurve(makePath({ id: 'p', pauses: [{ at: 0.3, seconds: 1 }, { at: 0.8, seconds: 2 }] }), anchors, closed)

const scene = (path: Path): Scene => ({ width: 1080, height: 1920, background: '#fff', paths: [path], objects: [] })
const near = (a: number, b: number) => expect(a).toBeCloseTo(b, 6)

describe('transformPath', () => {
  it('boundsOf is the box around the points', () => {
    expect(boundsOf([{ x: 3, y: 9 }, { x: -1, y: 4 }])).toEqual({ left: -1, top: 4, right: 3, bottom: 9 })
    expect(boundsOf([])).toBeNull()
  })

  it('[PBT] move then move back gives the same path; pauses never change', () => {
    fc.assert(
      fc.property(anchorsArb, fc.integer({ min: -500, max: 500 }), fc.integer({ min: -500, max: 500 }), (anchors, dx, dy) => {
        const p = curvePath(anchors)
        const back = translatePath(translatePath(p, { x: dx, y: dy }), { x: -dx, y: -dy })
        expect(back.pauses).toEqual(p.pauses)
        back.points.forEach((q, k) => {
          near(q.x, p.points[k].x)
          near(q.y, p.points[k].y)
        })
      }),
    )
  })

  it('[PBT] resize by s then 1/s gives the same path; the curve stays the flattened points', () => {
    fc.assert(
      fc.property(anchorsArb, fc.double({ min: 0.2, max: 5, noNaN: true }), (anchors, s) => {
        const p = curvePath(anchors)
        const o = { x: 10, y: 20 }
        const once = scalePath(p, o, s)
        const back = scalePath(once, o, 1 / s)
        back.points.forEach((q, k) => {
          expect(q.x).toBeCloseTo(p.points[k].x, 5)
          expect(q.y).toBeCloseTo(p.points[k].y, 5)
        })
        expect(once.pauses).toEqual(p.pauses)
        // scaling the curve is the same as scaling its flat points (same shape, same fractions)
        if (once.source?.kind === 'curve') {
          const flat = flatten(once.source.anchors, false)
          expect(flat[0].x).toBeCloseTo(once.points[0].x, 6)
          expect(flat[flat.length - 1].y).toBeCloseTo(once.points[once.points.length - 1].y, 6)
        }
      }),
    )
  })

  it('a move keeps the centre of the box inside the scene', () => {
    const p = curvePath([{ p: { x: 100, y: 100 }, smooth: false }, { p: { x: 200, y: 200 }, smooth: false }])
    const moved = movePathFrom(p, { x: 5000, y: -5000 })(scene(p)).paths[0]
    const box = boundsOf(moved.points)
    expect(box && (box.left + box.right) / 2).toBe(1080)
    expect(box && (box.top + box.bottom) / 2).toBe(0)
  })

  it('a corner drag resizes about the top-left and keeps proportions', () => {
    const p = curvePath([{ p: { x: 100, y: 100 }, smooth: false }, { p: { x: 300, y: 200 }, smooth: false }])
    const r = resizePathFrom(p, { x: 200, y: 10 })(scene(p)).paths[0]
    expect(boundsOf(r.points)).toEqual({ left: 100, top: 100, right: 500, bottom: 300 })
  })

  it('never resizes below the minimum size', () => {
    const p = curvePath([{ p: { x: 100, y: 100 }, smooth: false }, { p: { x: 300, y: 200 }, smooth: false }])
    const r = resizePathFrom(p, { x: -1000, y: -1000 })(scene(p)).paths[0]
    const box = boundsOf(r.points)
    expect(box && Math.min(box.right - box.left, box.bottom - box.top)).toBeCloseTo(MIN_PATH_SIZE, 9)
  })

  it('resizes a straight line (no height) by its length', () => {
    const p = curvePath([{ p: { x: 0, y: 50 }, smooth: false }, { p: { x: 100, y: 50 }, smooth: false }])
    expect(boundsOf(resizePathFrom(p, { x: 100, y: 0 })(scene(p)).paths[0].points)?.right).toBe(200)
  })

  it('works on plain paths too, and returns the same scene for no change or a bad value', () => {
    const p = makePath({ id: 'p', points: [{ x: 0, y: 0 }, { x: 10, y: 10 }] })
    const s = scene(p)
    expect(movePathFrom(p, { x: 1, y: 2 })(s).paths[0].points[0]).toEqual({ x: 1, y: 2 })
    expect(movePathFrom(p, { x: 0, y: 0 })(s)).toBe(s)
    expect(movePathFrom(p, { x: NaN, y: 0 })(s)).toBe(s)
  })
})

const kinds: ShapeKind[] = [...PRESET_KINDS]

describe('shapes', () => {
  it('the presets are Line, Arc, Circle and Spiral, in that order (Square and Star are gone)', () => {
    expect(PRESET_KINDS).toEqual(['line', 'arc', 'circle', 'spiral'])
  })

  it('the line goes straight from left to right through the middle', () => {
    const s = shapeCurve('line', { x: 0, y: 0 }, 100)
    expect(s.anchors.map((a) => a.p)).toEqual([{ x: -50, y: 0 }, { x: 50, y: 0 }])
    expect(s.closed).toBe(false)
  })

  it('the arc is one smooth up-and-down hump from left to right, as flat as the Figma icon (281:612), centred', () => {
    const s = shapeCurve('arc', { x: 0, y: 0 }, 180)
    expect(s.closed).toBe(false)
    expect(s.anchors).toHaveLength(2)
    const pts = flatten(s.anchors, false)
    const h = 180 * ARC_HEIGHT
    expect(ARC_HEIGHT).toBeCloseTo(0.365, 3)
    expect(pts[0]).toEqual({ x: -90, y: h / 2 })
    expect(pts[pts.length - 1]).toEqual({ x: 90, y: h / 2 })
    const top = Math.min(...pts.map((p) => p.y))
    expect(top).toBeCloseTo(-h / 2, 0)
    // up, then down: y falls to the middle, then rises
    const mid = pts.findIndex((p) => p.y === top)
    for (let k = 1; k <= mid; k++) expect(pts[k].y).toBeLessThanOrEqual(pts[k - 1].y + 1e-9)
    for (let k = mid + 1; k < pts.length; k++) expect(pts[k].y).toBeGreaterThanOrEqual(pts[k - 1].y - 1e-9)
    expect(Math.abs(pts[mid].x)).toBeLessThan(2)
  })

  it('the circle starts at the top and goes clockwise (to the right first)', () => {
    const s = shapeCurve('circle', { x: 0, y: 0 }, 100)
    expect(s.anchors[0].p.x).toBeCloseTo(0, 9)
    expect(s.anchors[0].p.y).toBeCloseTo(-50, 9)
    expect(s.anchors[1].p.x).toBeGreaterThan(0)
    expect(s.closed).toBe(true)
  })

  it('every point of the circle is on the circle (within a small error)', () => {
    const s = shapeCurve('circle', { x: 0, y: 0 }, 200)
    for (const p of flatten(s.anchors, true)) expect(Math.abs(Math.hypot(p.x, p.y) - 100)).toBeLessThan(0.1 + FLATNESS)
  })

  it('the spiral starts at its open outer end and winds inward', () => {
    const s = shapeCurve('spiral', { x: 0, y: 0 }, 200)
    expect(s.closed).toBe(false)
    const pts = flatten(s.anchors, false)
    const r = (k: number) => Math.hypot(pts[k].x, pts[k].y)
    expect(r(0)).toBeCloseTo(100, 6)
    expect(r(pts.length - 1)).toBeCloseTo(10, 0)
    // inward over each quarter of the path
    const q = Math.floor(pts.length / 4)
    for (let k = q; k < pts.length; k += q) expect(r(k)).toBeLessThan(r(k - q))
    expect(s.anchors.length).toBeLessThan(40)
  })

  it('[PBT] every shape fits inside the scene, for any scene size', () => {
    fc.assert(
      fc.property(fc.constantFrom(...kinds), fc.integer({ min: 20, max: 4000 }), fc.integer({ min: 20, max: 4000 }), (kind, width, height) => {
        const s = shapeForScene(kind, { width, height })
        for (const p of flatten(s.anchors, s.closed)) {
          expect(p.x).toBeGreaterThanOrEqual(0)
          expect(p.x).toBeLessThanOrEqual(width)
          expect(p.y).toBeGreaterThanOrEqual(0)
          expect(p.y).toBeLessThanOrEqual(height)
        }
      }),
    )
  })

  it('the circle ends where it starts', () => {
    for (const kind of ['circle'] as const) {
      const s = shapeForScene(kind, { width: 1080, height: 1920 })
      const pts = flatten(s.anchors, true)
      expect(pts[pts.length - 1]).toEqual(pts[0])
    }
  })
})
