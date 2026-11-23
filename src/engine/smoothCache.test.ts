import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { preparePath } from './path'
import { smoothedPose } from './smooth'
import { PoseCache } from './smoothCache'
import { makePath, pathArb } from './testHelpers'
import type { Pose } from './types'

const points = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }]
const smooth = fc.double({ min: 0.05, max: 0.95, noNaN: true })
const times = fc.array(fc.integer({ min: 0, max: 8000 }), { minLength: 1, maxLength: 12 })

const same = (a: Pose, b: Pose) => Object.is(a.x, b.x) && Object.is(a.y, b.y) && Object.is(a.angle, b.angle)

describe('PoseCache', () => {
  it('[PBT] matches the pure smoothedPose exactly for any order of calls (forward, backward, jumps)', () => {
    fc.assert(
      fc.property(pathArb, smooth, times, fc.integer({ min: 0, max: 3 }), (base, smoothness, ts, i) => {
        const path = makePath({ ...base, points, motion: { ...base.motion, smoothness, faceDirection: true } })
        const prepared = preparePath(points)
        const cache = new PoseCache()
        return ts.every((t) => same(cache.smoothedPose(path, prepared, i, t), smoothedPose(path, prepared, i, t)))
      }),
      { numRuns: 30 },
    )
  })

  it('[PBT] gives the same pose at time T whatever frame rate led up to it', () => {
    fc.assert(
      fc.property(pathArb, smooth, fc.integer({ min: 500, max: 6000 }), (base, smoothness, target) => {
        const path = makePath({ ...base, points, motion: { ...base.motion, smoothness } })
        const prepared = preparePath(points)
        const want = smoothedPose(path, prepared, 1, target)
        return [1000 / 30, 1000 / 60, 1000 / 144, 41.7].every((frameMs) => {
          const cache = new PoseCache()
          for (let t = 0; t < target; t += frameMs) cache.smoothedPose(path, prepared, 1, t)
          return same(cache.smoothedPose(path, prepared, 1, target), want)
        })
      }),
      { numRuns: 20 },
    )
  })

  it('keeps separate state for each object', () => {
    const path = makePath({ points, motion: { smoothness: 0.7, spacing: 30, speed: 50 } })
    const prepared = preparePath(points)
    const cache = new PoseCache()
    for (let t = 0; t <= 3000; t += 100) {
      for (const i of [0, 1, 2]) expect(same(cache.smoothedPose(path, prepared, i, t), smoothedPose(path, prepared, i, t))).toBe(true)
    }
  })

  it('restarts when the path settings change', () => {
    const prepared = preparePath(points)
    const cache = new PoseCache()
    const a = makePath({ points, motion: { smoothness: 0.3, speed: 50 } })
    cache.smoothedPose(a, prepared, 0, 2000)
    const b = { ...a, motion: { ...a.motion, smoothness: 0.9 } }
    expect(same(cache.smoothedPose(b, prepared, 0, 2100), smoothedPose(b, prepared, 0, 2100))).toBe(true)
  })

  it('restarts in a plain loop at the jump back to the start', () => {
    const path = makePath({ points, motion: { smoothness: 0.6, speed: 50, loop: true } })
    const prepared = preparePath(points)
    const cache = new PoseCache()
    for (let t = 4000; t <= 6500; t += 16.7) {
      expect(same(cache.smoothedPose(path, prepared, 0, t), smoothedPose(path, prepared, 0, t))).toBe(true)
    }
  })

  it('does no filtering work when smoothness is 0', () => {
    const path = makePath({ points, motion: { smoothness: 0 } })
    const cache = new PoseCache()
    cache.smoothedPose(path, preparePath(points), 0, 5000)
    expect(cache.stats.stepsRun).toBe(0)
  })

  it('stays linear in frames: 60 s of ping-pong at 60 fps runs about 120 steps per second, not per frame', () => {
    const path = makePath({ points, motion: { smoothness: 0.8, speed: 50, loop: true, reverse: true, spacing: 20 } })
    const prepared = preparePath(points)
    const cache = new PoseCache()
    const frames = 60 * 60
    for (let n = 0; n < frames; n++) for (const i of [0, 1, 2]) cache.smoothedPose(path, prepared, i, (n * 1000) / 60)
    // 3 objects x 60 s x 120 steps = 21600 (plus rounding), against millions without the cache
    expect(cache.stats.stepsRun).toBeLessThan(3 * 60 * 120 + 100)
    expect(cache.stats.restarts).toBe(3)
  })
})
