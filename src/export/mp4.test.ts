import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { preparePath, smoothedPose } from '../engine'
import type { Feel } from '../engine'
import { makePath } from '../engine/testHelpers'
import { ImageStore } from '../render/imageStore'
import type { Scene } from '../render/scene'
import { callsNamed, createFakeCtx } from '../render/testCtx'
import type { Call } from '../render/testCtx'
import { exportMp4 } from './mp4'
import type { Mp4Deps } from './mp4'
import type { Fps } from './types'

const line = [{ x: 0, y: 0 }, { x: 800, y: 0 }]
const images = new ImageStore()

function makeScene(motion: Parameters<typeof makePath>[0] = {}, size = { width: 1080, height: 1920 }): Scene {
  return {
    ...size,
    background: '#fff',
    paths: [makePath({ id: 'p', points: line, ...motion })],
    objects: [
      { id: 'a', pathId: 'p', kind: 'shape', shape: 'circle', size: 60, fill: '#000' },
      { id: 'b', pathId: 'p', kind: 'shape', shape: 'square', size: 60, fill: '#111' },
    ],
  }
}

interface Log {
  canvasSizes: [number, number][]
  frames: { timestamp: number; duration: number; calls: Call[] }[]
  keyFrames: (boolean | undefined)[]
  configured: unknown[]
  closedFrames: number
  encoderClosed: number
  chunks: number
  finalized: number
  ticks: number
}

interface FakeOptions {
  queue?: number
  failEncodeAt?: number
  errorCallbackAt?: number
  noContext?: boolean
  flushFails?: boolean
  onFrame?: (n: number) => void
}

function fakeDeps(options: FakeOptions = {}): { deps: Mp4Deps; log: Log } {
  const log: Log = { canvasSizes: [], frames: [], keyFrames: [], configured: [], closedFrames: 0, encoderClosed: 0, chunks: 0, finalized: 0, ticks: 0 }
  const fake = createFakeCtx()
  let queue = options.queue ?? 0
  let reportError: (e: unknown) => void = () => undefined
  let encoded = 0
  const deps: Mp4Deps = {
    createCanvas: (w, h) => {
      log.canvasSizes.push([w, h])
      return { getContext: () => (options.noContext ? null : fake.ctx) }
    },
    createEncoder: ({ output, error }) => {
      reportError = error
      return {
        configure: (c) => log.configured.push(c),
        encode: (_frame, o) => {
          if (options.failEncodeAt === encoded) throw new Error('encode failed')
          if (options.errorCallbackAt === encoded) reportError(new Error('hardware encoder lost'))
          encoded++
          log.keyFrames.push(o?.keyFrame)
          output({ n: encoded }, {})
        },
        flush: async () => {
          if (options.flushFails) throw new Error('flush failed')
        },
        close: () => {
          log.encoderClosed++
        },
        get encodeQueueSize() {
          return queue
        },
      }
    },
    createMuxer: () => ({
      addVideoChunk: () => {
        log.chunks++
      },
      finalize: () => {
        log.finalized++
      },
      getBuffer: () => new ArrayBuffer(16),
    }),
    createFrame: (_canvas, timestamp, duration) => {
      options.onFrame?.(log.frames.length)
      log.frames.push({ timestamp, duration, calls: fake.calls.splice(0) })
      return { close: () => void log.closedFrames++ }
    },
    tick: async () => {
      log.ticks++
      queue = Math.max(0, queue - 4)
    },
  }
  return { deps, log }
}

const base = { images, codec: 'avc1.640028', bitrate: 6_000_000 }

describe('exportMp4', () => {
  it('makes exactly the planned number of frames at fixed 1/fps steps', async () => {
    const { deps, log } = fakeDeps()
    const result = await exportMp4(makeScene({ motion: { speed: 100 } }), { ...base, fps: 30, loops: 3 }, deps)
    expect(result.status).toBe('done')
    expect(log.frames).toHaveLength(18) // 0.2 s x 3 loops x 30 fps
    expect(log.frames.map((f) => f.timestamp)).toEqual(Array.from({ length: 18 }, (_, n) => Math.round((n * 1e6) / 30)))
    expect(log.frames.every((f) => f.duration === Math.round(1e6 / 30))).toBe(true)
    expect(log.closedFrames).toBe(18)
    expect(log.chunks).toBe(18)
  })

  it('configures H.264 at the real size, finalizes once and returns an MP4 blob', async () => {
    const { deps, log } = fakeDeps()
    const result = await exportMp4(makeScene({ motion: { speed: 100 } }), { ...base, fps: 60, loops: 1 }, deps)
    expect(log.configured).toEqual([{ codec: 'avc1.640028', width: 1080, height: 1920, bitrate: 6_000_000, framerate: 60 }])
    expect(log.finalized).toBe(1)
    expect(log.encoderClosed).toBe(1)
    if (result.status !== 'done') throw new Error('expected done')
    expect(result.blob.type).toBe('video/mp4')
    expect(result.blob.size).toBe(16)
    expect(result.plan).toMatchObject({ width: 1080, height: 1920, frameCount: 12 })
  })

  it('renders at the real pixel size with scale 1 and never draws the path line', async () => {
    const { deps, log } = fakeDeps()
    await exportMp4(makeScene({ motion: { speed: 100 } }), { ...base, fps: 30, loops: 1 }, deps)
    expect(log.canvasSizes).toEqual([[1080, 1920]])
    const first = log.frames[0].calls
    expect(first[0]).toEqual(['setTransform', 1, 0, 0, 1, 0, 0])
    expect(log.frames.every((f) => callsNamed(f.calls, 'stroke').length === 0)).toBe(true)
  })

  it('rounds an odd size to even numbers', async () => {
    const { deps, log } = fakeDeps()
    const result = await exportMp4(makeScene({ motion: { speed: 100 } }, { width: 1081, height: 1921 }), { ...base, fps: 30, loops: 1 }, deps)
    expect(log.canvasSizes).toEqual([[1082, 1922]])
    expect(result.status === 'done' && result.plan.width % 2 === 0 && result.plan.height % 2 === 0).toBe(true)
  })

  it('asks for a key frame every two seconds', async () => {
    const { deps, log } = fakeDeps()
    await exportMp4(makeScene({ motion: { speed: 50, loop: true } }), { ...base, fps: 30, loops: 1 }, deps) // 5.1 s
    const keys = log.keyFrames.map((k, n) => (k ? n : -1)).filter((n) => n >= 0)
    expect(keys).toEqual([0, 60, 120])
  })

  it('reports progress as frame n of total', async () => {
    const { deps } = fakeDeps()
    const seen: [number, number][] = []
    await exportMp4(makeScene({ motion: { speed: 100 } }), { ...base, fps: 30, loops: 1, onProgress: (p) => seen.push([p.frame, p.total]) }, deps)
    expect(seen).toEqual([[1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 6]])
  })

  it('cancel stops encoding, frees everything and returns no file', async () => {
    const controller = new AbortController()
    const { deps, log } = fakeDeps({ onFrame: (n) => n === 3 && controller.abort() })
    const result = await exportMp4(makeScene({ motion: { speed: 100 } }), { ...base, fps: 30, loops: 5, signal: controller.signal }, deps)
    expect(result).toEqual({ status: 'cancelled' })
    expect(log.frames.length).toBeLessThan(30)
    expect(log.closedFrames).toBe(log.frames.length)
    expect(log.encoderClosed).toBe(1)
    expect(log.finalized).toBe(0)
  })

  it('does nothing when it is already cancelled', async () => {
    const controller = new AbortController()
    controller.abort()
    const { deps, log } = fakeDeps()
    const result = await exportMp4(makeScene(), { ...base, fps: 30, loops: 1, signal: controller.signal }, deps)
    expect(result).toEqual({ status: 'cancelled' })
    expect(log.frames).toHaveLength(0)
    expect(log.canvasSizes).toHaveLength(0)
  })

  it('returns a clear error when the encoder reports one', async () => {
    const { deps, log } = fakeDeps({ errorCallbackAt: 2 })
    const result = await exportMp4(makeScene({ motion: { speed: 100 } }), { ...base, fps: 30, loops: 3 }, deps)
    expect(result).toEqual({ status: 'error', message: 'hardware encoder lost' })
    expect(log.encoderClosed).toBe(1)
    expect(log.finalized).toBe(0)
  })

  it('returns an error when encode throws, and still closes the frame and the encoder', async () => {
    const { deps, log } = fakeDeps({ failEncodeAt: 1 })
    const result = await exportMp4(makeScene({ motion: { speed: 100 } }), { ...base, fps: 30, loops: 1 }, deps)
    expect(result).toEqual({ status: 'error', message: 'encode failed' })
    expect(log.closedFrames).toBe(log.frames.length)
    expect(log.encoderClosed).toBe(1)
  })

  it('returns an error when the final flush fails, or there is no drawing surface', async () => {
    expect((await exportMp4(makeScene({ motion: { speed: 100 } }), { ...base, fps: 30, loops: 1 }, fakeDeps({ flushFails: true }).deps)).status).toBe('error')
    const noCtx = await exportMp4(makeScene(), { ...base, fps: 30, loops: 1 }, fakeDeps({ noContext: true }).deps)
    expect(noCtx).toMatchObject({ status: 'error' })
  })

  it('waits while the encoder queue is full', async () => {
    const { deps, log } = fakeDeps({ queue: 20 })
    const result = await exportMp4(makeScene({ motion: { speed: 100 } }), { ...base, fps: 30, loops: 1 }, deps)
    expect(result.status).toBe('done')
    expect(log.ticks).toBeGreaterThanOrEqual(3)
  })

  it('draws the same poses as the pure smoothing filter (the cache changes nothing)', async () => {
    const scene = makeScene({ motion: { speed: 80, smoothness: 0.8, loop: true, reverse: true, spacing: 20 }, pauses: [{ at: 0.4, seconds: 0.5 }] })
    const { deps, log } = fakeDeps()
    await exportMp4(scene, { ...base, fps: 60, loops: 1 }, deps)
    const prepared = preparePath(line)
    log.frames.forEach((frame, n) => {
      const t = (n * 1000) / 60
      const [a, b] = callsNamed(frame.calls, 'translate')
      const poseA = smoothedPose(scene.paths[0], prepared, 0, t)
      const poseB = smoothedPose(scene.paths[0], prepared, 1, t)
      expect(a).toEqual(['translate', poseA.x, poseA.y])
      expect(b).toEqual(['translate', poseB.x, poseB.y])
    })
  })

  it('same scene exported twice gives identical frame times and poses', async () => {
    const scene = makeScene({ motion: { speed: 90, smoothness: 0.6, loop: true, reverse: true, spacing: 25, faceDirection: true }, pauses: [{ at: 0.5, seconds: 0.4 }] })
    const run = async () => {
      const { deps, log } = fakeDeps()
      await exportMp4(scene, { ...base, fps: 60, loops: 2 }, deps)
      return log.frames
    }
    const first = await run()
    const second = await run()
    expect(first.length).toBeGreaterThan(30)
    expect(second.map((f) => f.timestamp)).toEqual(first.map((f) => f.timestamp))
    expect(second).toEqual(first)
  })

  it('[PBT] two exports of the same scene always match, frame by frame', async () => {
    const motionArb = fc.record({
      speed: fc.integer({ min: 70, max: 100 }),
      spacing: fc.integer({ min: 0, max: 60 }),
      loop: fc.boolean(),
      reverse: fc.boolean(),
      faceDirection: fc.boolean(),
      smoothness: fc.double({ min: 0, max: 0.95, noNaN: true }),
    })
    const pauseArb = fc.array(fc.record({ at: fc.integer({ min: 0, max: 10 }).map((n) => n / 10), seconds: fc.constantFrom(0.5, 1) }), { maxLength: 1 })
    const feelArb = fc.constantFrom<Feel>('glide', 'bounce', 'zip', 'steady')
    await fc.assert(
      fc.asyncProperty(motionArb, pauseArb, feelArb, fc.constantFrom<Fps>(30, 60), fc.integer({ min: 1, max: 2 }), async (motion, pauses, feel, fps, loops) => {
        const scene = makeScene({ motion, pauses, feel })
        const run = async () => {
          const { deps, log } = fakeDeps()
          await exportMp4(scene, { ...base, fps, loops }, deps)
          return JSON.stringify(log.frames)
        }
        return (await run()) === (await run())
      }),
      { numRuns: 12 },
    )
  })
})
