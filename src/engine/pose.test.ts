import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { pointAt, preparePath } from './path'
import { rawPose } from './pose'
import { timelineAt } from './timeline'
import { makePath, pathArb } from './testHelpers'
import type { Point } from './types'

const coord = fc.integer({ min: -500, max: 500 })
const polyline = fc.array(fc.record({ x: coord, y: coord }), { minLength: 2, maxLength: 8 })
const time = fc.integer({ min: 0, max: 100000 })

const line: Point[] = [{ x: 0, y: 0 }, { x: 100, y: 0 }]

describe('rawPose', () => {
  it('puts the object at the path position for the timeline fraction', () => {
    const path = makePath({ points: line, motion: { speed: 50 } })
    const prepared = preparePath(path.points)
    const pose = rawPose(path, prepared, 0, 2550)
    expect(pose.x).toBeCloseTo(100 * timelineAt(path, 0, 2550).f)
    expect(pose.y).toBe(0)
  })

  it('angle is 0 when face direction is off', () => {
    const path = makePath({ points: [{ x: 0, y: 0 }, { x: 0, y: 100 }], motion: { faceDirection: false } })
    expect(rawPose(path, preparePath(path.points), 0, 1000).angle).toBe(0)
  })

  it('faces down the path going forward and back along it going backward', () => {
    const down = [{ x: 0, y: 0 }, { x: 0, y: 100 }]
    const fwd = makePath({ points: down, motion: { faceDirection: true } })
    const back = makePath({ points: down, motion: { faceDirection: true, reverse: true } })
    expect(rawPose(fwd, preparePath(down), 0, 1000).angle).toBeCloseTo(Math.PI / 2)
    expect(rawPose(back, preparePath(down), 0, 1000).angle).toBeCloseTo(-Math.PI / 2)
  })

  it('uses the last segment angle at the very end', () => {
    const bend = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]
    const path = makePath({ points: bend, motion: { faceDirection: true } })
    expect(rawPose(path, preparePath(bend), 0, 999999).angle).toBeCloseTo(Math.PI / 2)
  })

  it('does not flip when Bounce rebounds on a forward leg', () => {
    const path = makePath({ points: line, feel: 'bounce', motion: { faceDirection: true, speed: 50 } })
    const prepared = preparePath(line)
    for (let t = 0; t <= 5100; t += 50) expect(rawPose(path, prepared, 0, t).angle).toBeCloseTo(0)
  })

  it('does not throw on an empty path', () => {
    const path = makePath({ points: [], motion: { faceDirection: true } })
    expect(rawPose(path, preparePath([]), 0, 100)).toEqual({ x: 0, y: 0, angle: 0 })
  })

  it('[PBT] the angle matches the direction of travel on random polylines', () => {
    fc.assert(
      fc.property(polyline, pathArb, time, fc.integer({ min: 0, max: 4 }), (points, base, t, i) => {
        const path = makePath({ ...base, points, motion: { ...base.motion, faceDirection: true } })
        const prepared = preparePath(points)
        const { f, backward } = timelineAt(path, i, t)
        const step = backward ? -0.01 : 0.01
        fc.pre(f + step >= 0 && f + step <= 1)
        const a = pointAt(prepared, f)
        const b = pointAt(prepared, f + step)
        fc.pre(Math.hypot(b.x - a.x, b.y - a.y) > 1e-6)
        const want = Math.atan2(b.y - a.y, b.x - a.x)
        const got = rawPose(path, prepared, i, t).angle
        return Math.abs(Math.cos(got) - Math.cos(want)) < 1e-9 && Math.abs(Math.sin(got) - Math.sin(want)) < 1e-9
      }),
    )
  })

  it('[PBT] the position is always the path lookup of the timeline fraction', () => {
    fc.assert(
      fc.property(polyline, pathArb, time, fc.integer({ min: 0, max: 4 }), (points, base, t, i) => {
        const path = makePath({ ...base, points })
        const prepared = preparePath(points)
        const pose = rawPose(path, prepared, i, t)
        const want = pointAt(prepared, timelineAt(path, i, t).f)
        return pose.x === want.x && pose.y === want.y
      }),
    )
  })
})
