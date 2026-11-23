import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { cycleLengthMs } from '../engine'
import { makePath, pathArb } from '../engine/testHelpers'
import { FORMAT_SIZES } from '../render/scene'
import type { FormatId, Scene } from '../render/scene'
import { frameTimeMs, planExport, sceneLapMs, toEven, wholeLoops } from './plan'
import type { Fps } from './types'

const fpsArb = fc.constantFrom<Fps>(30, 60)

function scene(width: number, height: number, paths = [makePath({ motion: { speed: 100 } })]): Scene {
  return { width, height, background: '#fff', paths, objects: [] }
}

describe('preset sizes', () => {
  it('Reel is 1080 x 1920, Post is 1080 x 1080, Wide is 1920 x 1080', () => {
    const sizes = (['reel', 'post', 'wide'] as const).map((id) => {
      const p = planExport(scene(FORMAT_SIZES[id].width, FORMAT_SIZES[id].height), { fps: 30, loops: 1 })
      return [p.width, p.height]
    })
    expect(sizes).toEqual([[1080, 1920], [1080, 1080], [1920, 1080]])
  })
})

describe('toEven and wholeLoops', () => {
  it('rounds to the nearest even number', () => {
    expect([toEven(1080), toEven(1081), toEven(1079), toEven(1), toEven(0), toEven(Number.NaN)]).toEqual([1080, 1082, 1080, 2, 2, 2])
  })

  it('keeps loops as a whole number of at least 1', () => {
    expect([wholeLoops(3), wholeLoops(2.9), wholeLoops(0), wholeLoops(-4), wholeLoops(Number.NaN)]).toEqual([3, 2, 1, 1, 1])
  })
})

describe('planExport', () => {
  it('speed 100, 30 fps, one loop: 0.2 s makes 6 frames', () => {
    const plan = planExport(scene(1080, 1920), { fps: 30, loops: 1 })
    expect(plan).toMatchObject({ lapMs: 200, durationMs: 200, frameCount: 6, fps: 30, loops: 1 })
  })

  it('includes pauses and doubles a ping-pong lap', () => {
    const paused = makePath({ motion: { speed: 100 }, pauses: [{ at: 0.5, seconds: 1.8 }] })
    expect(planExport(scene(100, 100, [paused]), { fps: 60, loops: 2 })).toMatchObject({ lapMs: 2000, durationMs: 4000, frameCount: 240 })
    const pingPong = makePath({ motion: { speed: 100, loop: true, reverse: true } })
    expect(sceneLapMs(scene(100, 100, [pingPong]))).toBe(400)
  })

  it('uses the longest lap of several paths', () => {
    const slow = makePath({ id: 'slow', motion: { speed: 0 } })
    const fast = makePath({ id: 'fast', motion: { speed: 100 } })
    expect(sceneLapMs(scene(100, 100, [fast, slow]))).toBe(10000)
  })

  it('still plans one frame for a scene with no paths', () => {
    expect(planExport(scene(100, 100, []), { fps: 30, loops: 1 }).frameCount).toBe(1)
  })

  it('gives the same plan for the same input', () => {
    const s = scene(1080, 1920)
    expect(planExport(s, { fps: 60, loops: 3 })).toEqual(planExport(s, { fps: 60, loops: 3 }))
  })

  it('[PBT] frame count = duration x fps (rounded), and the plan is never empty', () => {
    fc.assert(
      fc.property(pathArb, fpsArb, fc.integer({ min: 1, max: 6 }), (path, fps, loops) => {
        const plan = planExport(scene(1080, 1920, [path]), { fps, loops })
        const want = Math.max(1, Math.round((cycleLengthMs(path) * loops * fps) / 1000))
        return plan.frameCount === want && plan.frameCount >= 1
      }),
    )
  })

  it('[PBT] exported width and height are always even, whatever the scene size', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4000 }), fc.integer({ min: 1, max: 4000 }), (w, h) => {
        const plan = planExport(scene(w, h), { fps: 30, loops: 1 })
        return plan.width % 2 === 0 && plan.height % 2 === 0 && Math.abs(plan.width - w) <= 1 && Math.abs(plan.height - h) <= 1
      }),
    )
  })

  it('[PBT] frame times are evenly spaced by 1/fps', () => {
    fc.assert(
      fc.property(fpsArb, fc.integer({ min: 0, max: 5000 }), (fps, n) => {
        const step = frameTimeMs(fps, n + 1) - frameTimeMs(fps, n)
        return Math.abs(step - 1000 / fps) < 1e-6 && frameTimeMs(fps, 0) === 0
      }),
    )
  })

  it('[PBT] the preset sizes come out exactly, whatever the motion', () => {
    fc.assert(
      fc.property(pathArb, fpsArb, fc.constantFrom<FormatId>('reel', 'post', 'wide'), (path, fps, id) => {
        const size = FORMAT_SIZES[id]
        const plan = planExport(scene(size.width, size.height, [path]), { fps, loops: 1 })
        return plan.width === size.width && plan.height === size.height
      }),
    )
  })
})
