import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import type { Anchor } from '../../engine'
import { makePath } from '../../engine/testHelpers'
import type { Scene } from '../../render/scene'
import { FLATNESS, flatten, nearestOnPolyline } from './bezier'
import { addAnchorAt, addAnchorNear, curveOf, minAnchors, moveAnchor, moveHandle, removeAnchor, setSmooth, withCurve } from './anchorEdits'
import { anchorsArb, pointArb } from './testArbs'

const corner = (x: number, y: number): Anchor => ({ p: { x, y }, smooth: false })

function sceneOf(anchors: Anchor[], closed = false): Scene {
  const path = withCurve(makePath({ id: 'p', pauses: [{ at: 0.4, seconds: 1 }] }), anchors, closed)
  return { width: 1080, height: 1920, background: '#fff', paths: [path, makePath({ id: 'other' })], objects: [] }
}

const curve = (s: Scene) => {
  const c = curveOf(s.paths[0])
  if (!c) throw new Error('no curve')
  return c
}

const closeShape = (a: Scene, b: Scene, limit: number) => {
  for (const p of a.paths[0].points) expect(nearestOnPolyline(b.paths[0].points, p)?.distance ?? 0).toBeLessThanOrEqual(limit)
  for (const p of b.paths[0].points) expect(nearestOnPolyline(a.paths[0].points, p)?.distance ?? 0).toBeLessThanOrEqual(limit)
}

const editArb = (n: number) =>
  fc.oneof(
    fc.tuple(fc.nat(n - 1), pointArb).map(([i, p]) => moveAnchor('p', i, p)),
    fc.tuple(fc.nat(n - 1), fc.constantFrom<'in' | 'out'>('in', 'out'), pointArb, fc.boolean()).map(([i, w, p, br]) => moveHandle('p', i, w, { x: p.x - 500, y: p.y - 500 }, br)),
    fc.tuple(fc.nat(n - 1), fc.boolean()).map(([i, s]) => setSmooth('p', i, s)),
    fc.tuple(fc.nat(n - 1), fc.double({ min: 0.05, max: 0.95, noNaN: true })).map(([i, t]) => addAnchorAt('p', i, t)),
    fc.nat(n - 1).map((i) => removeAnchor('p', i)),
    pointArb.map((p) => addAnchorNear('p', p)),
  )

describe('anchor edits', () => {
  it('moveAnchor moves the point and its handles with it', () => {
    const s = sceneOf([{ p: { x: 0, y: 0 }, out: { x: 10, y: 0 }, smooth: false }, corner(100, 0)])
    const next = moveAnchor('p', 0, { x: 5, y: 5 })(s)
    expect(curve(next).anchors[0]).toEqual({ p: { x: 5, y: 5 }, out: { x: 10, y: 0 }, smooth: false })
    expect(next.paths[0].points[0]).toEqual({ x: 5, y: 5 })
  })

  it('a smooth point keeps its handles in line; Alt-drag breaks the pair and makes a corner', () => {
    const s = sceneOf([corner(0, 0), { p: { x: 50, y: 0 }, in: { x: -10, y: 0 }, out: { x: 20, y: 0 }, smooth: true }, corner(100, 0)])
    const turned = curve(moveHandle('p', 1, 'out', { x: 0, y: 30 })(s)).anchors[1]
    expect(turned.out).toEqual({ x: 0, y: 30 })
    expect(turned.in?.x).toBeCloseTo(0, 9)
    expect(turned.in?.y).toBeCloseTo(-10, 9)
    expect(turned.smooth).toBe(true)
    const broken = curve(moveHandle('p', 1, 'out', { x: 0, y: 30 }, true)(s)).anchors[1]
    expect(broken.in).toEqual({ x: -10, y: 0 })
    expect(broken.smooth).toBe(false)
  })

  it('setSmooth gives handles in line with the neighbours, a third of the way; corner keeps the handles', () => {
    const s = sceneOf([corner(0, 0), corner(30, 30), corner(60, 0)])
    const a = curve(setSmooth('p', 1, true)(s)).anchors[1]
    expect(a.smooth).toBe(true)
    expect(a.in?.x).toBeCloseTo(-Math.hypot(30, 30) / 3, 9)
    expect(a.in?.y).toBeCloseTo(0, 9)
    expect(a.out?.x).toBeCloseTo(Math.hypot(30, 30) / 3, 9)
    const back = curve(setSmooth('p', 1, false)(setSmooth('p', 1, true)(s))).anchors[1]
    expect(back.smooth).toBe(false)
    expect(back.in).toEqual(a.in)
  })

  it('addAnchorAt on a straight segment adds a corner point in the middle', () => {
    const next = addAnchorAt('p', 0, 0.5)(sceneOf([corner(0, 0), corner(100, 0)]))
    expect(curve(next).anchors.map((a) => a.p)).toEqual([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }])
  })

  it('addAnchorNear adds the point where the user clicked the line', () => {
    const next = addAnchorNear('p', { x: 30, y: 8 })(sceneOf([corner(0, 0), corner(100, 0)]))
    expect(curve(next).anchors[1].p.x).toBeCloseTo(30, 4)
  })

  it('works on the closing segment of a closed path', () => {
    const s = sceneOf([corner(0, 0), corner(100, 0), corner(100, 100)], true)
    const next = addAnchorAt('p', 2, 0.5)(s)
    expect(curve(next).anchors.map((a) => a.p)).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 50, y: 50 }])
    expect(removeAnchor('p', 3)(next).paths[0]).toEqual(s.paths[0])
  })

  it('removeAnchor never goes below the minimum and drops an open end as it is', () => {
    const two = sceneOf([corner(0, 0), corner(1, 1)])
    expect(removeAnchor('p', 0)(two)).toBe(two)
    const tri = sceneOf([corner(0, 0), corner(1, 1), corner(2, 0)], true)
    expect(removeAnchor('p', 1)(tri)).toBe(tri)
    expect(curve(removeAnchor('p', 2)(sceneOf([corner(0, 0), corner(1, 1), corner(2, 0)]))).anchors).toHaveLength(2)
    expect(minAnchors(false)).toBe(2)
    expect(minAnchors(true)).toBe(3)
  })

  it('does nothing to a plain or freehand path, an unknown path or a bad value', () => {
    const plain: Scene = { width: 10, height: 10, background: '#fff', paths: [makePath({ id: 'p' })], objects: [] }
    expect(moveAnchor('p', 0, { x: 1, y: 1 })(plain)).toBe(plain)
    const s = sceneOf([corner(0, 0), corner(1, 1)])
    expect(moveAnchor('nope', 0, { x: 1, y: 1 })(s)).toBe(s)
    expect(moveAnchor('p', 9, { x: 1, y: 1 })(s)).toBe(s)
    expect(moveAnchor('p', 0, { x: NaN, y: 1 })(s)).toBe(s)
    expect(moveAnchor('p', 0, { x: 0, y: 0 })(s)).toBe(s)
    expect(addAnchorAt('p', 0, 0)(s)).toBe(s)
    expect(setSmooth('p', 0, false)(s)).toBe(s)
  })

  it('[PBT] after any sequence of edits, points always equal the flattened curve; pauses, other paths and the input never change', () => {
    fc.assert(
      fc.property(anchorsArb, fc.boolean(), fc.array(editArb(10), { maxLength: 12 }), (anchors, closed, edits) => {
        const start = sceneOf(anchors, closed && anchors.length >= 3)
        const frozen = JSON.stringify(start)
        let s = start
        for (const e of edits) {
          s = e(s)
          const c = curve(s)
          expect(s.paths[0].points).toEqual(flatten(c.anchors, c.closed))
          expect(c.anchors.length).toBeGreaterThanOrEqual(minAnchors(c.closed))
          expect(s.paths[0].pauses).toEqual(start.paths[0].pauses)
          expect(s.paths[1]).toBe(start.paths[1])
        }
        expect(JSON.stringify(start)).toBe(frozen)
      }),
      { numRuns: 80 },
    )
  })

  it('[PBT] adding a point does not change the shape', () => {
    fc.assert(
      fc.property(anchorsArb, fc.boolean(), fc.nat(), fc.double({ min: 0.05, max: 0.95, noNaN: true }), (anchors, closedWish, pick, t) => {
        const closed = closedWish && anchors.length >= 3
        const s = sceneOf(anchors, closed)
        const segments = closed ? anchors.length : anchors.length - 1
        closeShape(s, addAnchorAt('p', pick % segments, t)(s), 2 * FLATNESS + 1e-6)
      }),
      { numRuns: 60 },
    )
  })

  it('[PBT] adding then removing the same point gives back the same path', () => {
    fc.assert(
      fc.property(anchorsArb, fc.boolean(), fc.nat(), fc.double({ min: 0.05, max: 0.95, noNaN: true }), (anchors, closedWish, pick, t) => {
        const closed = closedWish && anchors.length >= 3
        const s = sceneOf(anchors, closed)
        const segments = closed ? anchors.length : anchors.length - 1
        const segment = pick % segments
        const back = removeAnchor('p', segment + 1)(addAnchorAt('p', segment, t)(s))
        const before = curve(s).anchors
        const after = curve(back).anchors
        expect(after).toHaveLength(before.length)
        after.forEach((a, k) => {
          const b = before[k]
          expect(a.smooth).toBe(b.smooth)
          for (const key of ['in', 'out'] as const) {
            expect(!!a[key]).toBe(!!b[key])
            expect(a[key]?.x ?? 0).toBeCloseTo(b[key]?.x ?? 0, 5)
            expect(a[key]?.y ?? 0).toBeCloseTo(b[key]?.y ?? 0, 5)
          }
          expect(a.p).toEqual(b.p)
        })
      }),
      { numRuns: 100 },
    )
  })

  it('[PBT] smooth points keep their two handles in line after any handle drag (without Alt)', () => {
    fc.assert(
      fc.property(fc.constantFrom<'in' | 'out'>('in', 'out'), pointArb, (which, p) => {
        const s = sceneOf([corner(0, 0), { p: { x: 50, y: 0 }, in: { x: -10, y: 3 }, out: { x: 10, y: -3 }, smooth: true }, corner(100, 0)])
        const offset = { x: p.x - 500, y: p.y - 500 }
        fc.pre(Math.hypot(offset.x, offset.y) > 0)
        const a = curve(moveHandle('p', 1, which, offset)(s)).anchors[1]
        if (!a.in || !a.out) throw new Error('handles lost')
        expect(Math.abs(a.in.x * a.out.y - a.in.y * a.out.x)).toBeLessThan(1e-6 * Math.hypot(a.in.x, a.in.y) * Math.hypot(a.out.x, a.out.y) + 1e-9)
        expect(a.in.x * a.out.x + a.in.y * a.out.y).toBeLessThanOrEqual(0)
      }),
    )
  })
})
