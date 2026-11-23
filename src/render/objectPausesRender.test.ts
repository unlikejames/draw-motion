import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { PoseCache, cycleLengthMs, preparePath, rawPose, smoothedPose } from '../engine'
import type { PausePoint } from '../engine'
import { makePath } from '../engine/testHelpers'
import { planExport, sceneLapMs } from '../export/plan'
import { ImageStore } from './imageStore'
import { renderScene } from './renderScene'
import type { Scene } from './scene'
import { callsNamed, createFakeCtx } from './testCtx'

const line = [{ x: 0, y: 0 }, { x: 800, y: 0 }]
const M = 5100 // speed 50

const pause: PausePoint = { at: 0.5, seconds: 2, overrides: { star: { stops: false } } }

function dot(id: string): Scene['objects'][number] {
  return { id, pathId: 'p', kind: 'shape', shape: 'circle', size: 40, fill: '#000' }
}

function sceneOf(ids: string[], motion: Parameters<typeof makePath>[0] = {}): Scene {
  return {
    width: 1080,
    height: 1920,
    background: '#fff',
    paths: [makePath({ id: 'p', points: line, motion: { speed: 50 }, pauses: [pause], ...motion })],
    objects: ids.map(dot),
  }
}

describe('export length with per-object pauses', () => {
  it('uses the longest object lap', () => {
    expect(sceneLapMs(sceneOf(['photo', 'star']))).toBe(M + 2000)
    expect(planExport(sceneOf(['photo', 'star']), { fps: 30, loops: 2 }).durationMs).toBe(2 * (M + 2000))
  })

  it('is shorter when every object skips the pause', () => {
    expect(sceneLapMs(sceneOf(['star']))).toBe(M)
  })

  it('counts a path with no objects once, with the default pauses', () => {
    expect(sceneLapMs(sceneOf([]))).toBe(M + 2000)
  })

  it('takes the longest ping-pong cycle', () => {
    expect(sceneLapMs(sceneOf(['photo', 'star'], { motion: { speed: 50, loop: true, reverse: true } }))).toBe(2 * (M + 2000))
  })

  it('[PBT] is the maximum of the object cycles, and at least as long as any single object', () => {
    const ids = fc.uniqueArray(fc.constantFrom('photo', 'star', 'label', 'x'), { minLength: 1, maxLength: 4 })
    fc.assert(
      fc.property(ids, fc.boolean(), fc.boolean(), (names, loop, reverse) => {
        const scene = sceneOf(names, { motion: { speed: 50, loop, reverse } })
        const cycles = names.map((id) => cycleLengthMs(scene.paths[0], id))
        return sceneLapMs(scene) === Math.max(...cycles)
      }),
    )
  })
})

describe('renderScene with per-object pauses', () => {
  const options = { scale: 1, showPaths: false, images: new ImageStore() }

  it('passes each object its own id, so the star moves on while the others hold', () => {
    const scene = sceneOf(['photo', 'star', 'label'])
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, scene, M * 0.5 + 500, options)
    const [photo, star, label] = callsNamed(calls, 'translate')
    expect(photo[1]).toBe(400) // held at the middle of an 800 px line
    expect(label[1]).toBe(400)
    expect(star[1] as number).toBeGreaterThan(400)
  })

  it('draws the same as the engine says', () => {
    const scene = sceneOf(['photo', 'star'])
    const prepared = preparePath(line)
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, scene, 3300, options)
    const want = rawPose(scene.paths[0], prepared, 1, 3300, 'star')
    expect(callsNamed(calls, 'translate')[1]).toEqual(['translate', want.x, want.y])
  })

  it('shows the pause marker with the default seconds', () => {
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, sceneOf(['photo']), 0, { ...options, showPaths: true })
    expect(callsNamed(calls, 'fillText')[0][1]).toBe('Pause 2s')
  })
})

describe('PoseCache with per-object pauses', () => {
  it('[PBT] matches the pure filter for every object id, in any call order', () => {
    const scene = sceneOf(['photo', 'star'], { motion: { speed: 60, smoothness: 0.7, spacing: 10 } })
    const path = scene.paths[0]
    const prepared = preparePath(line)
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.constantFrom('photo', 'star'), fc.integer({ min: 0, max: 8000 })), { minLength: 1, maxLength: 14 }), (calls) => {
        const cache = new PoseCache()
        return calls.every(([id, t]) => {
          const slot = id === 'photo' ? 0 : 1
          const a = cache.smoothedPose(path, prepared, slot, t, id)
          const b = smoothedPose(path, prepared, slot, t, id)
          return Object.is(a.x, b.x) && Object.is(a.y, b.y) && Object.is(a.angle, b.angle)
        })
      }),
      { numRuns: 30 },
    )
  })

  it('keeps separate state when two objects share a slot number but not an id', () => {
    const path = makePath({ id: 'p', points: line, motion: { speed: 50, smoothness: 0.6 }, pauses: [pause] })
    const prepared = preparePath(line)
    const cache = new PoseCache()
    for (let t = 2000; t <= 4000; t += 100) {
      for (const id of ['photo', 'star']) {
        expect(cache.smoothedPose(path, prepared, 0, t, id)).toEqual(smoothedPose(path, prepared, 0, t, id))
      }
    }
  })
})
