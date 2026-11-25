import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { makePath } from '../../engine/testHelpers'
import type { Scene } from '../../render/scene'
import { removePaths } from '../../store/documentEdits'
import { groupBounds, moveGroupFrom, rotateGroupFrom } from './groupTransform'
import { lineTouches, pathsInRect, rectFrom, segmentTouches } from './marquee'

const a = makePath({ id: 'a', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] })
const b = makePath({ id: 'b', points: [{ x: 200, y: 200 }, { x: 300, y: 300 }] })
const scene: Scene = {
  width: 1000,
  height: 1000,
  background: '#fff',
  paths: [a, b],
  objects: [
    { id: 'x', pathId: 'a', kind: 'shape', shape: 'circle', size: 10, fill: '#000' },
    { id: 'y', pathId: 'b', kind: 'shape', shape: 'circle', size: 10, fill: '#000' },
  ],
}

describe('selection rectangle maths', () => {
  it('a segment crossing the rectangle touches it even with both ends outside', () => {
    const r = rectFrom({ x: 10, y: 10 }, { x: -10, y: -10 })
    expect(r).toEqual({ left: -10, top: -10, right: 10, bottom: 10 })
    expect(segmentTouches({ x: -50, y: 0 }, { x: 50, y: 0 }, r)).toBe(true)
    expect(segmentTouches({ x: -50, y: 20 }, { x: 50, y: 20 }, r)).toBe(false)
    expect(segmentTouches({ x: -50, y: -40 }, { x: 40, y: 50 }, r)).toBe(true)
    expect(lineTouches([{ x: 0, y: 0 }], r)).toBe(true)
  })

  it('pathsInRect returns touched visible paths in layer order', () => {
    expect(pathsInRect(scene, rectFrom({ x: 50, y: -5 }, { x: 250, y: 250 }), new Set())).toEqual(['a', 'b'])
    expect(pathsInRect(scene, rectFrom({ x: 50, y: -5 }, { x: 250, y: 250 }), new Set(['a']))).toEqual(['b'])
    expect(pathsInRect(scene, rectFrom({ x: 500, y: 500 }, { x: 600, y: 600 }), new Set())).toEqual([])
  })

  it('property: a rectangle round any point of a segment touches it', () => {
    fc.assert(
      fc.property(fc.integer({ min: -500, max: 500 }), fc.integer({ min: -500, max: 500 }), fc.integer({ min: -500, max: 500 }), fc.integer({ min: -500, max: 500 }), fc.double({ min: 0, max: 1, noNaN: true }), (x1, y1, x2, y2, t) => {
        const p = { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t }
        return segmentTouches({ x: x1, y: y1 }, { x: x2, y: y2 }, rectFrom({ x: p.x - 1, y: p.y - 1 }, { x: p.x + 1, y: p.y + 1 }))
      }),
    )
  })
})

describe('group edits', () => {
  it('removePaths drops the paths and their objects; unknown ids give the same scene', () => {
    const next = removePaths(['a', 'b'])(scene)
    expect(next.paths).toEqual([])
    expect(next.objects).toEqual([])
    expect(removePaths(['a'])(scene).objects.map((o) => o.id)).toEqual(['y'])
    expect(removePaths(['nope'])(scene)).toBe(scene)
  })

  it('moving a group by d moves every point by d', () => {
    const next = moveGroupFrom([a, b], { x: 10, y: 20 })(scene)
    expect(groupBounds(next.paths)).toEqual({ left: 10, top: 20, right: 310, bottom: 320 })
  })

  it('property: rotating a group there and back gives the same points', () => {
    fc.assert(
      fc.property(fc.double({ min: -3, max: 3, noNaN: true }), (angle) => {
        const center = { x: 150, y: 150 }
        const once = rotateGroupFrom([a, b], center, angle)(scene)
        const back = rotateGroupFrom(once.paths, center, -angle)(once)
        return back.paths.every((p, i) => p.points.every((q, k) => {
          const o = scene.paths[i]?.points[k]
          return o !== undefined && Math.abs(q.x - o.x) < 1e-6 && Math.abs(q.y - o.y) < 1e-6
        }))
      }),
    )
  })
})
