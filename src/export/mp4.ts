import { ArrayBufferTarget, Muxer } from 'mp4-muxer'
import { PoseCache } from '../engine'
import type { Ctx2D } from '../render/drawObject'
import { renderScene } from '../render/renderScene'
import type { Scene } from '../render/scene'
import { frameTimeMs, planExport } from './plan'
import type { ExportOptions, ExportResult, RunOptions } from './types'

export interface FrameLike {
  close(): void
}

export interface EncoderConfig {
  codec: string
  width: number
  height: number
  bitrate: number
  framerate: number
}

export interface EncoderLike {
  configure(config: EncoderConfig): void
  encode(frame: FrameLike, options?: { keyFrame?: boolean }): void
  flush(): Promise<void>
  close(): void
  readonly encodeQueueSize: number
}

export interface MuxerLike {
  addVideoChunk(chunk: unknown, meta: unknown): void
  finalize(): void
  getBuffer(): ArrayBuffer
}

export interface CanvasLike {
  getContext(kind: '2d'): Ctx2D | null
}

/** Everything that touches the browser. The real versions come from `defaultMp4Deps`; tests pass fakes. */
export interface Mp4Deps {
  createCanvas(width: number, height: number): CanvasLike
  createEncoder(handlers: { output: (chunk: unknown, meta: unknown) => void; error: (e: unknown) => void }): EncoderLike
  createMuxer(plan: { width: number; height: number; fps: number }): MuxerLike
  createFrame(canvas: CanvasLike, timestampUs: number, durationUs: number): FrameLike
  /** Gives the browser a moment to breathe (keeps the page responsive). */
  tick(): Promise<void>
}

export interface Mp4Options extends ExportOptions, RunOptions {
  /** From `detectExport`. */
  codec: string
  bitrate: number
}

const MAX_QUEUE = 8
const YIELD_EVERY = 8

export function defaultMp4Deps(): Mp4Deps {
  return {
    createCanvas: (width, height) => new OffscreenCanvas(width, height),
    createEncoder: ({ output, error }) => {
      const encoder = new VideoEncoder({ output: (chunk, meta) => output(chunk, meta), error })
      return {
        configure: (config) => encoder.configure(config),
        encode: (frame, options) => encoder.encode(frame as VideoFrame, options),
        flush: () => encoder.flush(),
        close: () => encoder.close(),
        get encodeQueueSize() {
          return encoder.encodeQueueSize
        },
      }
    },
    createMuxer: ({ width, height, fps }) => {
      const target = new ArrayBufferTarget()
      const muxer = new Muxer({ target, video: { codec: 'avc', width, height, frameRate: fps }, fastStart: 'in-memory' })
      return {
        addVideoChunk: (chunk, meta) =>
          muxer.addVideoChunk(chunk as EncodedVideoChunk, meta as EncodedVideoChunkMetadata | undefined),
        finalize: () => muxer.finalize(),
        getBuffer: () => target.buffer,
      }
    },
    createFrame: (canvas, timestampUs, durationUs) =>
      new VideoFrame(canvas as unknown as OffscreenCanvas, { timestamp: timestampUs, duration: durationUs }),
    tick: () => new Promise((resolve) => setTimeout(resolve, 0)),
  }
}

function messageOf(e: unknown): string {
  if (e instanceof Error && e.message) return e.message
  if (typeof e === 'string' && e) return e
  return 'The video encoder stopped unexpectedly.'
}

/**
 * Exports the scene as an MP4, video only, rendered in the browser.
 * Never screen-records: every frame is drawn by `renderScene` at t = n / fps, at the real pixel size.
 * One PoseCache serves the whole export, so smoothing only runs the new steps for each frame.
 */
export async function exportMp4(scene: Scene, options: Mp4Options, deps: Mp4Deps = defaultMp4Deps()): Promise<ExportResult> {
  const { signal, onProgress, images } = options
  const plan = planExport(scene, options)
  let failure: string | null = null
  let encoder: EncoderLike | undefined

  const closeEncoder = () => {
    try {
      encoder?.close()
    } catch {
      // Already closed.
    }
  }

  try {
    if (signal?.aborted) return { status: 'cancelled' }

    const canvas = deps.createCanvas(plan.width, plan.height)
    const ctx = canvas.getContext('2d')
    if (!ctx) return { status: 'error', message: 'Could not create a drawing surface for the video.' }

    const muxer = deps.createMuxer(plan)
    encoder = deps.createEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => {
        failure = messageOf(e)
      },
    })
    encoder.configure({ codec: options.codec, width: plan.width, height: plan.height, bitrate: options.bitrate, framerate: plan.fps })

    const cache = new PoseCache()
    const frameUs = Math.round(1e6 / plan.fps)
    const keyEvery = plan.fps * 2

    for (let n = 0; n < plan.frameCount; n++) {
      if (signal?.aborted) {
        closeEncoder()
        return { status: 'cancelled' }
      }
      if (failure) {
        closeEncoder()
        return { status: 'error', message: failure }
      }
      while (encoder.encodeQueueSize > MAX_QUEUE && !signal?.aborted && !failure) await deps.tick()

      renderScene(ctx, scene, frameTimeMs(plan.fps, n), { scale: 1, showPaths: false, images, cache })
      const frame = deps.createFrame(canvas, Math.round((n * 1e6) / plan.fps), frameUs)
      try {
        encoder.encode(frame, { keyFrame: n % keyEvery === 0 })
      } finally {
        frame.close()
      }
      onProgress?.({ frame: n + 1, total: plan.frameCount })
      if (n % YIELD_EVERY === YIELD_EVERY - 1) await deps.tick()
    }

    await encoder.flush()
    if (signal?.aborted) {
      closeEncoder()
      return { status: 'cancelled' }
    }
    if (failure) {
      closeEncoder()
      return { status: 'error', message: failure }
    }
    muxer.finalize()
    closeEncoder()
    return { status: 'done', blob: new Blob([muxer.getBuffer()], { type: 'video/mp4' }), plan }
  } catch (e) {
    closeEncoder()
    return { status: 'error', message: failure ?? messageOf(e) }
  }
}
