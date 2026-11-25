import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { preparePath, pointAt } from '../../engine'
import { makePath } from '../../engine/testHelpers'
import type { MotionObject, Scene } from '../../render/scene'
import { flatten } from './bezier'
import { pathFromCurve } from './newPath'
import { shapeCurve } from './shapes'
import { squareCurve } from './testShapes'
import { anchorsArb } from './testArbs'
import {
  MIN_OBJECT_SIZE,
  SNAP_DEG,
  boxCorners,
  orientedBox,
  resizePathFrom,
  rotatePath,
  rotatePathFrom,
  scaleObject,
  turnFor,
} from './transformPath'
import { withCurve } from './anchorEdits'

const square = { ...pathFromCurve('sq', squareCurve({ x: 400, y: 400 }, 200).anchors, true), pauses: [{ at: 0.3, seconds: 1 }] }
const objects: MotionObject[] = [
  { id: 'img', pathId: 'sq', kind: 'image', imageId: 'x', width: 120, height: 60 },
  { id: 'dot', pathId: 'sq', kind: 'shape', shape: 'circle', size: 80, fill: '#000' },
  { id: 'txt', pathId: 'sq', kind: 'text', text: 'SALE', fontSize: 40, fontWeight: 800, fill: '#000' },
  { id: 'other', pathId: 'elsewhere', kind: 'shape', shape: 'star', size: 50, fill: '#000' },
]
const scene: Scene = { width: 1000, height: 1000, background: '#fff', paths: [square, makePath({ id: 'elsewhere' })], objects }
const near = (a: number, b: number, digits = 6) => expect(a).toBeCloseTo(b, digits)

describe('resizing a path scales its objects', () => {
  it('half the size: images, shapes and text on that path are half the size; other objects stay', () => {
    const own = objects.filter((o) => o.pathId === 'sq')
    const s = resizePathFrom(square, { x: -100, y: -100 }, own)(scene) // 200 -> 100 wide
    const byId = new Map(s.objects.map((o) => [o.id, o]))
    expect(byId.get('img')).toMatchObject({ width: 60, height: 30 })
    expect(byId.get('dot')).toMatchObject({ size: 40 })
    expect(byId.get('txt')).toMatchObject({ fontSize: 20 })
    expect(byId.get('other')).toBe(objects[3])
  })

  it('never makes an object smaller than the minimum, and keeps an image\'s proportions there', () => {
    expect(scaleObject(objects[1], 0.01)).toMatchObject({ size: MIN_OBJECT_SIZE })
    const img = scaleObject(objects[0], 0.01)
    expect(img.kind === 'image' && img.height).toBe(MIN_OBJECT_SIZE)
    expect(img.kind === 'image' && img.width).toBe(2 * MIN_OBJECT_SIZE)
    const tiny: MotionObject = { id: 't', pathId: 'sq', kind: 'shape', shape: 'circle', size: 4, fill: '#000' }
    expect(scaleObject(tiny, 0.5)).toEqual(tiny) // already under the minimum: not made smaller
  })

  it('[PBT] objects scale by exactly the path\'s factor (above the minimum)', () => {
    fc.assert(
      fc.property(fc.integer({ min: -80, max: 400 }), (d) => {
        const s = resizePathFrom(square, { x: d, y: d }, objects.slice(0, 3))(scene)
        const b = orientedBox(s.paths[0].points, 0)
        const k = b ? (2 * b.hw) / 200 : 1
        const dot = s.objects.find((o) => o.id === 'dot')
        expect(dot?.kind === 'shape' && dot.size).toBeCloseTo(Math.max(80 * k, MIN_OBJECT_SIZE), 6)
      }),
    )
  })

  it('no objects given: only the path changes, as before', () => {
    const s = resizePathFrom(square, { x: 100, y: 100 })(scene)
    expect(s.objects).toBe(scene.objects)
  })
})

describe('rotating a path', () => {
  const c = { x: 400, y: 400 }

  it('turns points, curve points and handles about the centre, and remembers the angle', () => {
    const r = rotatePath(square, c, Math.PI / 2)
    const a = r.source?.anchors[0].p
    near(a?.x ?? 0, 500)
    near(a?.y ?? 0, 300)
    expect(r.rotation).toBeCloseTo(Math.PI / 2, 12)
    const circle = pathFromCurve('c', shapeCurve('circle', c, 200).anchors, true)
    const h = rotatePath(circle, c, Math.PI / 2).source?.anchors[0].out
    near(h?.x ?? 0, 0)
    near(h?.y ?? 0, 0.5523 * 100, 3)
  })

  it('[PBT] rotate then rotate back gives the same path; pause points sit at the same place along it', () => {
    fc.assert(
      fc.property(anchorsArb, fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }), fc.integer({ min: 0, max: 1000 }), fc.integer({ min: 0, max: 1000 }), (anchors, a, cx, cy) => {
        const p = { ...withCurve(makePath({ id: 'p' }), anchors, false), pauses: [{ at: 0.42, seconds: 1 }] }
        const center = { x: cx, y: cy }
        const turned = rotatePath(p, center, a)
        expect(turned.pauses).toEqual(p.pauses)
        // the pause is where the turned path's point at the same fraction is: the old place, turned
        const before = pointAt(preparePath(p.points), 0.42)
        const after = pointAt(preparePath(turned.points), 0.42)
        const dx = before.x - center.x
        const dy = before.y - center.y
        near(after.x, center.x + dx * Math.cos(a) - dy * Math.sin(a), 4)
        near(after.y, center.y + dx * Math.sin(a) + dy * Math.cos(a), 4)
        const back = rotatePath(turned, center, -a)
        expect(back.rotation).toBeUndefined()
        back.points.forEach((q, k) => {
          near(q.x, p.points[k].x, 5)
          near(q.y, p.points[k].y, 5)
        })
        back.source?.anchors.forEach((q, k) => {
          near(q.p.x, anchors[k].p.x, 5)
          near(q.out?.x ?? 0, anchors[k].out?.x ?? 0, 5)
        })
        // the points stay the flattened curve
        if (turned.source) expect(flatten(turned.source.anchors, false).length).toBeGreaterThan(0)
      }),
      { numRuns: 60 },
    )
  })

  it('Shift snaps the total turn to 15 degrees', () => {
    const step = (SNAP_DEG * Math.PI) / 180
    expect(turnFor(0, (22 * Math.PI) / 180, true)).toBeCloseTo(step, 12)
    expect(turnFor(step, (10 * Math.PI) / 180, true)).toBeCloseTo(step, 12) // 15 + 10 = 25 -> 30
    expect(turnFor(0, 0.3, false)).toBe(0.3)
    const r = rotatePathFrom(square, c, (50 * Math.PI) / 180, true)(scene).paths[0]
    expect(r.rotation).toBeCloseTo((45 * Math.PI) / 180, 12)
  })

  it('the box turns with the path: same size, turned corners', () => {
    const r = rotatePath(square, c, Math.PI / 6)
    const box = orientedBox(r.points, r.rotation ?? 0)
    near(box?.hw ?? 0, 100)
    near(box?.hh ?? 0, 100)
    const corners = box ? boxCorners(box) : []
    const tl = r.source?.anchors[0].p
    near(corners[0].x, tl?.x ?? 0)
    near(corners[0].y, tl?.y ?? 0)
  })

  it('resize of a turned path scales in its own frame: still a square of the same turn', () => {
    const r = rotatePath(square, c, Math.PI / 4)
    const s = resizePathFrom(r, { x: 0, y: 100 * Math.SQRT2 })(scene) // straight down the turned diagonal
    const p = s.paths[0]
    const box = orientedBox(p.points, p.rotation ?? 0)
    expect(p.rotation).toBeCloseTo(Math.PI / 4, 12)
    near(box?.hw ?? 0, box?.hh ?? 1)
    expect(box?.hw ?? 0).toBeGreaterThan(100)
  })

  it('a bad number changes nothing', () => {
    expect(rotatePathFrom(square, c, NaN)(scene)).toBe(scene)
    expect(rotatePathFrom(square, { x: NaN, y: 0 }, 1)(scene)).toBe(scene)
  })
})
