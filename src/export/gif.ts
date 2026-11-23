import { applyPalette, GIFEncoder, quantize } from 'gifenc'
import type { Palette } from 'gifenc'
import { PoseCache } from '../engine'
import type { Ctx2D } from '../render/drawObject'
import { renderScene } from '../render/renderScene'
import type { Scene } from '../render/scene'
import { frameTimeMs, planExport } from './plan'
import type { ExportOptions, ExportPlan, ExportResult, RunOptions } from './types'

/** GIFs get big fast, so they are capped. The page tells the user. */
export const GIF_MAX_FPS = 15
export const GIF_MAX_SIDE = 480
export const GIF_CAP_NOTE = 'GIF is limited to 15 frames per second and 480 pixels on the long side to keep the file small.'

export interface GifEncoderLike {
  writeFrame(index: Uint8Array, width: number, height: number, options: { palette: Palette; delay: number; repeat: number }): void
  finish(): void
  bytes(): Uint8Array
}

export interface GifCanvasLike {
  getContext(kind: '2d'): Ctx2D | null
}

/** Everything that touches the browser or gifenc. Tests pass fakes. */
export interface GifDeps {
  createCanvas(width: number, height: number): GifCanvasLike
  readPixels(ctx: Ctx2D, width: number, height: number): Uint8ClampedArray
  createEncoder(): GifEncoderLike
  quantize(rgba: Uint8ClampedArray): Palette
  applyPalette(rgba: Uint8ClampedArray, palette: Palette): Uint8Array
  tick(): Promise<void>
}

export function defaultGifDeps(): GifDeps {
  return {
    createCanvas: (width, height) => new OffscreenCanvas(width, height),
    readPixels: (ctx, width, height) => ctx.getImageData(0, 0, width, height).data,
    createEncoder: () => GIFEncoder(),
    quantize: (rgba) => quantize(rgba, 256),
    applyPalette: (rgba, palette) => applyPalette(rgba, palette),
    tick: () => new Promise((resolve) => setTimeout(resolve, 0)),
  }
}

export type GifOptions = ExportOptions & RunOptions

/** Same plan as MP4, but at most 15 fps and 480 px on the long side. */
export function planGif(scene: Scene, options: ExportOptions): ExportPlan {
  const base = planExport(scene, options)
  // Size comes from the scene itself: a GIF has no even-size rule, so no rounding up to even.
  const side = Math.max(scene.width, scene.height)
  const shrink = side > GIF_MAX_SIDE ? GIF_MAX_SIDE / side : 1
  const fps = Math.min(options.fps, GIF_MAX_FPS)
  return {
    ...base,
    width: Math.max(1, Math.round(scene.width * shrink)),
    height: Math.max(1, Math.round(scene.height * shrink)),
    fps,
    frameCount: Math.max(1, Math.round((base.durationMs / 1000) * fps)),
  }
}

/**
 * Frame delays in ms. A GIF stores delays in hundredths of a second, so each delay is a multiple
 * of 10. Rounding is shared across frames, so the total length stays within 10 ms of the real length.
 */
export function gifDelaysMs(fps: number, frameCount: number): number[] {
  const delays: number[] = []
  let used = 0
  for (let n = 0; n < frameCount; n++) {
    const end = Math.round(((n + 1) * 100) / fps)
    delays.push(Math.max(1, end - used) * 10)
    used += Math.max(1, end - used)
  }
  return delays
}

function messageOf(e: unknown): string {
  return e instanceof Error && e.message ? e.message : 'The GIF encoder stopped unexpectedly.'
}

const YIELD_EVERY = 4

/**
 * Exports the scene as a GIF. Same render function and fixed time step as MP4.
 * Used when the browser has no `VideoEncoder` (for example Firefox) or no H.264 for the size.
 */
export async function exportGif(scene: Scene, options: GifOptions, deps: GifDeps = defaultGifDeps()): Promise<ExportResult> {
  const { signal, onProgress, images } = options
  const plan = planGif(scene, options)
  try {
    if (signal?.aborted) return { status: 'cancelled' }
    const canvas = deps.createCanvas(plan.width, plan.height)
    const ctx = canvas.getContext('2d')
    if (!ctx) return { status: 'error', message: 'Could not create a drawing surface for the GIF.' }

    const gif = deps.createEncoder()
    const cache = new PoseCache()
    const scale = plan.width / scene.width
    const delays = gifDelaysMs(plan.fps, plan.frameCount)

    for (let n = 0; n < plan.frameCount; n++) {
      if (signal?.aborted) return { status: 'cancelled' }
      renderScene(ctx, scene, frameTimeMs(plan.fps, n), { scale, showPaths: false, images, cache })
      const pixels = deps.readPixels(ctx, plan.width, plan.height)
      const palette = deps.quantize(pixels)
      gif.writeFrame(deps.applyPalette(pixels, palette), plan.width, plan.height, { palette, delay: delays[n], repeat: 0 })
      onProgress?.({ frame: n + 1, total: plan.frameCount })
      if (n % YIELD_EVERY === YIELD_EVERY - 1) await deps.tick()
    }

    if (signal?.aborted) return { status: 'cancelled' }
    gif.finish()
    const bytes = gif.bytes()
    return { status: 'done', blob: new Blob([bytes.slice().buffer], { type: 'image/gif' }), plan }
  } catch (e) {
    return { status: 'error', message: messageOf(e) }
  }
}
