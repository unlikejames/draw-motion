import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { makePath } from '../engine/testHelpers'
import { ImageStore } from '../render/imageStore'
import type { Scene } from '../render/scene'
import { callsNamed, createFakeCtx } from '../render/testCtx'
import type { Call } from '../render/testCtx'
import { exportGif, GIF_CAP_NOTE, gifDelaysMs, planGif } from './gif'
import type { GifDeps } from './gif'
import type { Fps } from './types'

const line = [{ x: 0, y: 0 }, { x: 800, y: 0 }]
const images = new ImageStore()

function makeScene(size = { width: 1080, height: 1920 }, motion: Parameters<typeof makePath>[0] = { motion: { speed: 100 } }): Scene {
  return {
    ...size,
    background: '#fff',
    paths: [makePath({ id: 'p', points: line, ...motion })],
    objects: [{ id: 'a', pathId: 'p', kind: 'shape', shape: 'circle', size: 60, fill: '#000' }],
  }
}

interface Log {
  canvasSizes: [number, number][]
  frames: { size: [number, number]; palette: unknown; delay: number; repeat: number; calls: Call[] }[]
  finished: number
  ticks: number
}

function fakeDeps(opts: { noContext?: boolean; failQuantizeAt?: number; onFrame?: (n: number) => void } = {}): { deps: GifDeps; log: Log } {
  const log: Log = { canvasSizes: [], frames: [], finished: 0, ticks: 0 }
  const fake = createFakeCtx()
  const deps: GifDeps = {
    createCanvas: (w, h) => {
      log.canvasSizes.push([w, h])
      return { getContext: () => (opts.noContext ? null : fake.ctx) }
    },
    readPixels: (_ctx, w, h) => new Uint8ClampedArray(w * h * 4),
    createEncoder: () => ({
      writeFrame: (_index, w, h, o) => {
        opts.onFrame?.(log.frames.length)
        log.frames.push({ size: [w, h], palette: o.palette, delay: o.delay, repeat: o.repeat, calls: fake.calls.splice(0) })
      },
      finish: () => void log.finished++,
      bytes: () => new Uint8Array([71, 73, 70]),
    }),
    quantize: () => {
      if (opts.failQuantizeAt === log.frames.length) throw new Error('quantize failed')
      return [[0, 0, 0]]
    },
    applyPalette: (rgba) => new Uint8Array(rgba.length / 4),
    tick: async () => void log.ticks++,
  }
  return { deps, log }
}

const run = { images }

describe('planGif', () => {
  it('caps the long side at 480 px and keeps the shape (Reel 1080 x 1920 becomes 270 x 480)', () => {
    expect(planGif(makeScene(), { fps: 30, loops: 1 })).toMatchObject({ width: 270, height: 480 })
    expect(planGif(makeScene({ width: 1920, height: 1080 }), { fps: 30, loops: 1 })).toMatchObject({ width: 480, height: 270 })
    expect(planGif(makeScene({ width: 1080, height: 1080 }), { fps: 30, loops: 1 })).toMatchObject({ width: 480, height: 480 })
    // Post 4:5
    expect(planGif(makeScene({ width: 1080, height: 1350 }), { fps: 30, loops: 1 })).toMatchObject({ width: 384, height: 480 })
  })

  it('does not enlarge a small scene', () => {
    expect(planGif(makeScene({ width: 200, height: 100 }), { fps: 30, loops: 1 })).toMatchObject({ width: 200, height: 100 })
  })

  it('caps the frame rate at 15 and says so in the note', () => {
    expect(planGif(makeScene(), { fps: 60, loops: 1 }).fps).toBe(15)
    expect(planGif(makeScene(), { fps: 30, loops: 1 }).fps).toBe(15)
    expect(GIF_CAP_NOTE).toContain('15 frames per second')
    expect(GIF_CAP_NOTE).toContain('480 pixels')
  })

  it('[PBT] never bigger than 480 px, never faster than 15 fps, and at least one frame', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4000 }), fc.integer({ min: 1, max: 4000 }), fc.constantFrom<Fps>(30, 60), fc.integer({ min: 1, max: 4 }), (w, h, fps, loops) => {
        const plan = planGif(makeScene({ width: w, height: h }), { fps, loops })
        const longSide = Math.max(w, h)
        const limit = Math.min(longSide, 480)
        return Math.max(plan.width, plan.height) <= Math.max(limit, 1) && plan.width >= 1 && plan.height >= 1 && plan.fps <= 15 && plan.frameCount >= 1
      }),
    )
  })
})

describe('gifDelaysMs', () => {
  it('[PBT] each delay is a multiple of 10 ms and the total stays within 10 ms of the real length', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 30 }), fc.integer({ min: 1, max: 600 }), (fps, count) => {
        const delays = gifDelaysMs(fps, count)
        const total = delays.reduce((a, b) => a + b, 0)
        return delays.length === count && delays.every((d) => d >= 10 && d % 10 === 0) && Math.abs(total - (count * 1000) / fps) <= 10
      }),
    )
  })

  it('15 fps alternates 70 and 60 ms (about 66.7 ms each)', () => {
    expect(gifDelaysMs(15, 6)).toEqual([70, 60, 70, 70, 60, 70])
  })
})

describe('exportGif', () => {
  it('writes one frame per planned frame at the capped size, with a palette and delay', async () => {
    const { deps, log } = fakeDeps()
    const result = await exportGif(makeScene(), { ...run, fps: 30, loops: 5 }, deps) // 0.2 s x 5 = 1 s at 15 fps
    expect(result.status).toBe('done')
    expect(log.canvasSizes).toEqual([[270, 480]])
    expect(log.frames).toHaveLength(15)
    expect(log.frames.every((f) => f.size[0] === 270 && f.size[1] === 480 && f.delay >= 10)).toBe(true)
    expect(log.finished).toBe(1)
    if (result.status === 'done') {
      expect(result.blob.type).toBe('image/gif')
      expect(result.plan).toMatchObject({ frameCount: 15, fps: 15 })
    }
  })

  it('uses the same render function, scaled down, with no path line', async () => {
    const { deps, log } = fakeDeps()
    await exportGif(makeScene(), { ...run, fps: 30, loops: 1 }, deps)
    expect(log.frames[0].calls[0]).toEqual(['setTransform', 0.25, 0, 0, 0.25, 0, 0])
    expect(log.frames.every((f) => callsNamed(f.calls, 'stroke').length === 0)).toBe(true)
    expect(callsNamed(log.frames[0].calls, 'arc')).toHaveLength(1)
  })

  it('loops forever', async () => {
    const { deps, log } = fakeDeps()
    await exportGif(makeScene(), { ...run, fps: 30, loops: 5 }, deps)
    expect(log.frames.every((f) => f.repeat === 0)).toBe(true)
  })

  it('reports progress as frame n of total', async () => {
    const { deps } = fakeDeps()
    const seen: [number, number][] = []
    await exportGif(makeScene(), { ...run, fps: 30, loops: 5, onProgress: (p) => seen.push([p.frame, p.total]) }, deps)
    expect(seen[0]).toEqual([1, 15])
    expect(seen[seen.length - 1]).toEqual([15, 15])
    expect(seen).toHaveLength(15)
  })

  it('cancel returns no file and does not finish the GIF', async () => {
    const controller = new AbortController()
    const { deps, log } = fakeDeps({ onFrame: (n) => n === 4 && controller.abort() })
    const result = await exportGif(makeScene(), { ...run, fps: 30, loops: 10, signal: controller.signal }, deps)
    expect(result).toEqual({ status: 'cancelled' })
    expect(log.frames.length).toBeLessThan(30)
    expect(log.finished).toBe(0)
  })

  it('does nothing when already cancelled', async () => {
    const controller = new AbortController()
    controller.abort()
    const { deps, log } = fakeDeps()
    expect(await exportGif(makeScene(), { ...run, fps: 30, loops: 1, signal: controller.signal }, deps)).toEqual({ status: 'cancelled' })
    expect(log.canvasSizes).toHaveLength(0)
  })

  it('returns a clear error when the encoder fails or there is no drawing surface', async () => {
    expect(await exportGif(makeScene(), { ...run, fps: 30, loops: 5 }, fakeDeps({ failQuantizeAt: 2 }).deps)).toEqual({ status: 'error', message: 'quantize failed' })
    expect((await exportGif(makeScene(), { ...run, fps: 30, loops: 1 }, fakeDeps({ noContext: true }).deps)).status).toBe('error')
  })

  it('gives the browser breathing room while it works', async () => {
    const { deps, log } = fakeDeps()
    await exportGif(makeScene(), { ...run, fps: 30, loops: 5 }, deps)
    expect(log.ticks).toBeGreaterThanOrEqual(3)
  })

  it('same scene exported twice gives identical frames', async () => {
    const scene = makeScene(undefined, { motion: { speed: 90, smoothness: 0.7, loop: true, reverse: true, spacing: 20 } })
    const once = async () => {
      const { deps, log } = fakeDeps()
      await exportGif(scene, { ...run, fps: 30, loops: 1 }, deps)
      return JSON.stringify(log.frames)
    }
    expect(await once()).toBe(await once())
  })
})
