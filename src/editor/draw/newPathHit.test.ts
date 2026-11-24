import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { preparePath } from '../../engine'
import { makePath } from '../../engine/testHelpers'
import type { Scene } from '../../render/scene'
import { FLATNESS, flatten, nearestOnPolyline } from './bezier'
import { fitTolerance, freehandToCurve, nextPathId, pathFromCurve } from './newPath'
import { HIT_PX, hitTest } from './hitTest'
import type { HitContext } from './hitTest'
import { shapeCurve } from './shapes'
import { pointArb } from './testArbs'

describe('new paths', () => {
  it('nextPathId picks the first free number', () => {
    expect(nextPathId({ paths: [] })).toBe('path-1')
    expect(nextPathId({ paths: [makePath({ id: 'path-1' }), makePath({ id: 'path-3' })] })).toBe('path-2')
  })

  it('pathFromCurve makes a plain path: no pauses, points from the curve, engine can use it', () => {
    const p = pathFromCurve('path-1', [{ p: { x: 0, y: 0 }, smooth: false }, { p: { x: 100, y: 0 }, smooth: false }], false)
    expect(p.pauses).toEqual([])
    expect(p.points).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }])
    expect(preparePath(p.points).total).toBe(100)
    expect(p.source?.closed).toBe(false)
  })

  it('a Shift line is two corner points from the start to the end', () => {
    const pts = [{ x: 0, y: 0 }, { x: 40, y: 13 }, { x: 90, y: 50 }]
    expect(freehandToCurve(pts, true, 1)).toEqual([{ p: { x: 0, y: 0 }, smooth: false }, { p: { x: 90, y: 50 }, smooth: false }])
  })

  it('gives nothing for a line that never moved, or bad numbers', () => {
    expect(freehandToCurve([{ x: 1, y: 1 }, { x: 1, y: 1 }], false, 1)).toBeNull()
    expect(freehandToCurve([{ x: NaN, y: 1 }, { x: 3, y: 3 }], false, 1)).toBeNull()
  })

  it('the tolerance is 1.5 screen pixels at the drawing zoom', () => {
    expect(fitTolerance(0.5)).toBe(3)
    expect(fitTolerance(0)).toBe(1.5)
  })

  it('[PBT] a freehand line becomes a curve that keeps every drawn point close, with exact ends and no more points than drawn', () => {
    fc.assert(
      fc.property(fc.array(pointArb, { minLength: 2, maxLength: 80 }), fc.double({ min: 0.2, max: 3, noNaN: true }), (pts, zoom) => {
        const anchors = freehandToCurve(pts, false, zoom)
        const distinct = pts.filter((p, k) => k === 0 || p.x !== pts[k - 1].x || p.y !== pts[k - 1].y)
        if (distinct.length < 2) {
          expect(anchors).toBeNull()
          return
        }
        expect(anchors).not.toBeNull()
        if (!anchors) return
        expect(anchors[0].p).toEqual(distinct[0])
        expect(anchors[anchors.length - 1].p).toEqual(distinct[distinct.length - 1])
        expect(anchors.length).toBeLessThanOrEqual(distinct.length)
        const flat = flatten(anchors, false)
        for (const p of distinct) expect(nearestOnPolyline(flat, p)?.distance ?? 0).toBeLessThanOrEqual(fitTolerance(zoom) + FLATNESS + 1e-6)
      }),
      { numRuns: 60 },
    )
  })
})

describe('hitTest', () => {
  const square = pathFromCurve('sq', shapeCurve('square', { x: 500, y: 500 }, 200).anchors, true)
  const line = makePath({ id: 'line', points: [{ x: 0, y: 100 }, { x: 1000, y: 100 }] })
  const scene: Scene = { width: 1080, height: 1920, background: '#fff', paths: [line, square], objects: [] }
  const ctx = (over: Partial<HitContext> = {}): HitContext => ({ scene, selectedPathId: 'sq', selectedIndex: null, hiddenPathIds: new Set(), zoom: 1, ...over })

  it('finds a point of the selected path, then the box corner, a line, inside the box, empty', () => {
    expect(hitTest({ x: 402, y: 401 }, ctx())).toEqual({ kind: 'point', pathId: 'sq', index: 0 })
    expect(hitTest({ x: 500, y: 100 }, ctx())).toMatchObject({ kind: 'line', pathId: 'line' })
    expect(hitTest({ x: 500, y: 500 }, ctx())).toEqual({ kind: 'box', pathId: 'sq' })
    expect(hitTest({ x: 50, y: 900 }, ctx())).toEqual({ kind: 'empty' })
  })

  it('the box corner wins over a point that is not there and over the line', () => {
    const tri = pathFromCurve('tri', [{ p: { x: 0, y: 0 }, smooth: false }, { p: { x: 100, y: 50 }, smooth: false }, { p: { x: 50, y: 100 }, smooth: false }], true)
    const s: Scene = { ...scene, paths: [tri] }
    expect(hitTest({ x: 108, y: 107 }, { ...ctx(), scene: s, selectedPathId: 'tri' })).toEqual({ kind: 'corner', pathId: 'tri' })
  })

  it('finds a handle of the selected point only', () => {
    const c = pathFromCurve('c', shapeCurve('circle', { x: 500, y: 500 }, 200).anchors, true)
    const s: Scene = { ...scene, paths: [c] }
    const handle = { x: 500 + 0.5523 * 100, y: 400 }
    expect(hitTest(handle, { ...ctx(), scene: s, selectedPathId: 'c', selectedIndex: 0 })).toEqual({ kind: 'handle', pathId: 'c', index: 0, which: 'out' })
    expect(hitTest(handle, { ...ctx(), scene: s, selectedPathId: 'c', selectedIndex: null }).kind).not.toBe('handle')
  })

  it('the top-most path wins where lines cross, and hidden paths are skipped', () => {
    const a = makePath({ id: 'a', points: [{ x: 0, y: 0 }, { x: 100, y: 100 }] })
    const b = makePath({ id: 'b', points: [{ x: 100, y: 0 }, { x: 0, y: 100 }] })
    const s: Scene = { ...scene, paths: [a, b] }
    const none = { scene: s, selectedPathId: null, selectedIndex: null, zoom: 1 }
    expect(hitTest({ x: 50, y: 50 }, { ...none, hiddenPathIds: new Set() })).toMatchObject({ kind: 'line', pathId: 'a' })
    expect(hitTest({ x: 50, y: 50 }, { ...none, hiddenPathIds: new Set(['a']) })).toMatchObject({ kind: 'line', pathId: 'b' })
  })

  it('[PBT] a point is found when the pointer is within the hit radius on screen, at any zoom', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.1, max: 8, noNaN: true }), fc.double({ min: 0, max: 0.95, noNaN: true }), fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }), (zoom, share, angle) => {
        const r = (HIT_PX * share) / zoom
        const p = { x: 400 + Math.cos(angle) * r, y: 400 + Math.sin(angle) * r }
        // only a point can be this close at small zooms; the nearest point wins
        const hit = hitTest(p, ctx({ zoom, scene: { ...scene, paths: [square] } }))
        expect(hit.kind).toBe('point')
      }),
    )
  })
})
