import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { preparePath } from '../../engine'
import { makePath } from '../../engine/testHelpers'
import type { Scene } from '../../render/scene'
import { FLATNESS, flatten, nearestOnPolyline } from './bezier'
import { fitTolerance, freehandToCurve, nextPathId, pathFromCurve } from './newPath'
import { BOX_PAD_PX, GRAB_PAD_PX, HIT_PX, hitTest, moveBox } from './hitTest'
import type { HitContext } from './hitTest'
import { squareCurve } from './testShapes'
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
  const square = pathFromCurve('sq', squareCurve({ x: 500, y: 500 }, 200).anchors, true)
  const line = makePath({ id: 'line', points: [{ x: 0, y: 100 }, { x: 1000, y: 100 }] })
  const scene: Scene = { width: 1080, height: 1920, background: '#fff', paths: [line, square], objects: [] }
  const ctx = (over: Partial<HitContext> = {}): HitContext => ({ scene, selectedPathId: 'sq', hiddenPathIds: new Set(), zoom: 1, ...over })

  it('finds the box corner, a line, inside the box, empty; never a point (paths have no editable points)', () => {
    // the box hugs the square, so its top-left corner handle sits on the path's corner and wins there
    expect(hitTest({ x: 402, y: 401 }, ctx())).toEqual({ kind: 'corner', pathId: 'sq', corner: 0 })
    expect(hitTest({ x: 450, y: 401 }, ctx()).kind).toBe('line')
    expect(hitTest({ x: 500, y: 100 }, ctx())).toMatchObject({ kind: 'line', pathId: 'line' })
    expect(hitTest({ x: 500, y: 500 }, ctx())).toEqual({ kind: 'box', pathId: 'sq' })
    expect(hitTest({ x: 50, y: 900 }, ctx())).toEqual({ kind: 'empty' })
  })

  it('the box corner wins over a point that is not there and over the line', () => {
    const tri = pathFromCurve('tri', [{ p: { x: 0, y: 0 }, smooth: false }, { p: { x: 100, y: 50 }, smooth: false }, { p: { x: 50, y: 100 }, smooth: false }], true)
    const s: Scene = { ...scene, paths: [tri] }
    expect(hitTest({ x: 101, y: 101 }, { ...ctx(), scene: s, selectedPathId: 'tri' })).toEqual({ kind: 'corner', pathId: 'tri', corner: 2 })
  })

  it('the box hugs the path, but what you can grab, resize and rotate keeps its old size (James, 2026-11-27)', () => {
    const box = moveBox(square, 1)
    expect(box).toMatchObject({ center: { x: 500, y: 500 }, hw: 100, hh: 100 })
    expect(BOX_PAD_PX).toBe(0)
    // resize: HIT_PX round each of the box's own corners
    expect(hitTest({ x: 600 + HIT_PX * 0.7, y: 600 + HIT_PX * 0.7 }, ctx()).kind).toBe('corner')
    // stretch: still GRAB_PAD_PX + HIT_PX out from the line, as when the box sat GRAB_PAD_PX outside it
    expect(hitTest({ x: 600 + GRAB_PAD_PX + HIT_PX - 1, y: 500 }, ctx())).toEqual({ kind: 'edge', pathId: 'sq', side: 'right' })
    expect(hitTest({ x: 600 + GRAB_PAD_PX + HIT_PX + 1, y: 500 }, ctx()).kind).toBe('empty')
    // rotate: the ring round the old corners, GRAB_PAD_PX out
    expect(hitTest({ x: 600 + GRAB_PAD_PX + 10, y: 400 - GRAB_PAD_PX - 4 }, ctx()).kind).toBe('rotate')
  })

  it('[PBT] at any zoom, the grab area reaches GRAB_PAD_PX (screen) outside the hugging box on every side', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.2, max: 6, noNaN: true }), fc.double({ min: 0, max: 0.99, noNaN: true }), fc.constantFrom(0, 1, 2, 3), (zoom, share, side) => {
        const out = (GRAB_PAD_PX * share) / zoom
        const at = [
          { x: 600 + out, y: 520 },
          { x: 400 - out, y: 520 },
          { x: 520, y: 600 + out },
          { x: 520, y: 400 - out },
        ][side] as { x: number; y: number }
        // just outside the line: an edge (stretch) or still the line itself, never empty
        expect(['edge', 'line']).toContain(hitTest(at, ctx({ zoom })).kind)
      }),
    )
  })

  it('the top-most path wins where lines cross, and hidden paths are skipped', () => {
    const a = makePath({ id: 'a', points: [{ x: 0, y: 0 }, { x: 100, y: 100 }] })
    const b = makePath({ id: 'b', points: [{ x: 100, y: 0 }, { x: 0, y: 100 }] })
    const s: Scene = { ...scene, paths: [a, b] }
    const none = { scene: s, selectedPathId: null, zoom: 1 }
    expect(hitTest({ x: 50, y: 50 }, { ...none, hiddenPathIds: new Set() })).toMatchObject({ kind: 'line', pathId: 'a' })
    expect(hitTest({ x: 50, y: 50 }, { ...none, hiddenPathIds: new Set(['a']) })).toMatchObject({ kind: 'line', pathId: 'b' })
  })

  it('[PBT] a corner of the selected path is never a point, at any zoom: it is its line, or the rotate ring just outside', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.1, max: 8, noNaN: true }), fc.double({ min: 0, max: 0.95, noNaN: true }), fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }), (zoom, share, angle) => {
        const r = (HIT_PX * share) / zoom
        const p = { x: 400 + Math.cos(angle) * r, y: 400 + Math.sin(angle) * r }
        const hit = hitTest(p, ctx({ zoom, scene: { ...scene, paths: [square] } }))
        expect(['line', 'box', 'rotate', 'corner', 'edge']).toContain(hit.kind)
      }),
    )
  })
})
