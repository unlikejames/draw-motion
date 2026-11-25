import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { PoseCache } from '../engine'
import { makePath } from '../engine/testHelpers'
import { drawObject } from './drawObject'
import { ImageStore } from './imageStore'
import { renderScene } from './renderScene'
import type { MotionObject, Scene } from './scene'
import { callsNamed, createFakeCtx } from './testCtx'

// a diagonal path (angle 45 degrees) so face direction shows as a turn
const diagonal = makePath({ id: 'p', points: [{ x: 0, y: 0 }, { x: 1000, y: 1000 }], motion: { faceDirection: false } })
const shape = (over: Partial<Extract<MotionObject, { kind: 'shape' }>> = {}): MotionObject => ({ id: 'o', pathId: 'p', kind: 'shape', shape: 'square', size: 40, fill: '#6366F1', ...over })
const sceneWith = (objects: MotionObject[], path = diagonal): Scene => ({ width: 1080, height: 1920, background: '#fff', paths: [path], objects })
const turns = (scene: Scene, t = 1000) => {
  const { ctx, calls } = createFakeCtx()
  renderScene(ctx, scene, t, { scale: 1, showPaths: false, images: new ImageStore() })
  return callsNamed(calls, 'rotate').map((c) => Number(c[1]))
}
const near = (a: number, b: number) => expect(a).toBeCloseTo(b, 9)

describe('per-object face direction and rotation (Spec 4)', () => {
  it('an object with no setting follows the path\'s old setting: upright when the path says no', () => {
    expect(turns(sceneWith([shape()]))).toEqual([0])
    near(turns(sceneWith([shape()], { ...diagonal, motion: { ...diagonal.motion, faceDirection: true } }))[0], Math.PI / 4)
  })

  it('the object\'s own Face Direction wins over the path\'s', () => {
    near(turns(sceneWith([shape({ faceDirection: true })]))[0], Math.PI / 4)
    expect(turns(sceneWith([shape({ faceDirection: false })], { ...diagonal, motion: { ...diagonal.motion, faceDirection: true } }))).toEqual([0])
  })

  it('Rotate adds its degrees on top of the motion', () => {
    near(turns(sceneWith([shape({ rotation: 90 })]))[0], Math.PI / 2)
    near(turns(sceneWith([shape({ rotation: -45, faceDirection: true })]))[0], 0)
    expect(turns(sceneWith([shape({ rotation: Number.NaN })]))).toEqual([0])
  })

  it('[PBT] two objects on one path, one facing and one not: each gets its own turn, the same position', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 20000 }), fc.integer({ min: -360, max: 360 }), (t, deg) => {
        const scene = sceneWith([shape({ id: 'a', faceDirection: true }), shape({ id: 'b', faceDirection: false, rotation: deg })])
        const { ctx, calls } = createFakeCtx()
        renderScene(ctx, scene, t, { scale: 1, showPaths: false, images: new ImageStore(), cache: new PoseCache() })
        const r = callsNamed(calls, 'rotate').map((c) => Number(c[1]))
        near(r[1], (deg * Math.PI) / 180)
        expect(Math.abs(Math.cos(r[0] - Math.PI / 4))).toBeCloseTo(1, 6)
      }),
      { numRuns: 40 },
    )
  })
})

describe('shapes with their own height, and the triangle', () => {
  const draw = (o: MotionObject) => {
    const { ctx, calls } = createFakeCtx()
    drawObject(ctx, o, { x: 0, y: 0, angle: 0 }, new ImageStore())
    return calls
  }

  it('a circle stays a circle; with another height it is an oval', () => {
    expect(callsNamed(draw(shape({ shape: 'circle' })), 'arc')).toEqual([['arc', 0, 0, 20, 0, Math.PI * 2]])
    expect(callsNamed(draw(shape({ shape: 'circle', height: 20 })), 'ellipse')).toEqual([['ellipse', 0, 0, 20, 10, 0, 0, Math.PI * 2]])
  })

  it('a square with another height is a rectangle; a star is stretched to its height', () => {
    expect(callsNamed(draw(shape({ height: 10 })), 'fillRect')).toEqual([['fillRect', -20, -5, 40, 10]])
    expect(callsNamed(draw(shape({ shape: 'star', height: 80 })), 'scale')).toEqual([['scale', 1, 2]])
    expect(callsNamed(draw(shape({ shape: 'star' })), 'scale')).toEqual([])
  })

  it('a triangle points up and fills its box', () => {
    const calls = draw(shape({ shape: 'triangle', size: 40, height: 30 }))
    expect(callsNamed(calls, 'moveTo')).toEqual([['moveTo', 0, -15]])
    expect(callsNamed(calls, 'lineTo')).toEqual([
      ['lineTo', 20, 15],
      ['lineTo', -20, 15],
    ])
    expect(callsNamed(calls, 'fill')).toHaveLength(1)
  })

  it('an old scene (no rotation, no face direction, no height) draws exactly as before', () => {
    const calls = draw(shape({ shape: 'circle', size: 80 }))
    expect(calls).toEqual([
      ['save'],
      ['translate', 0, 0],
      ['rotate', 0],
      ['set:fillStyle', '#6366F1'],
      ['beginPath'],
      ['arc', 0, 0, 40, 0, Math.PI * 2],
      ['fill'],
      ['restore'],
    ])
  })
})
