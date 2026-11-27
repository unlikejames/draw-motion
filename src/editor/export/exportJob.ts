import { exportFileName } from '../../export/download'
import { GIF_MAX_FPS, GIF_MAX_SIDE, exportGif } from '../../export/gif'
import { exportMp4 } from '../../export/mp4'
import type { Mp4Options } from '../../export/mp4'
import { planExport, sceneLapMs } from '../../export/plan'
import { detectExport, suggestedBitrate } from '../../export/support'
import type { ExportSupport } from '../../export/support'
import type { ExportOptions, ExportPlan, ExportResult, Fps, RunOptions } from '../../export/types'
import type { ImageStore } from '../../render/imageStore'
import { FORMAT_SIZES } from '../../render/scene'
import type { FormatId, Scene } from '../../render/scene'

export type ExportFormat = 'mp4' | 'gif'
export type Quality = 'standard' | 'high'

/** A scene to export: its name and its data with hidden paths already left out. */
export interface ExportScene {
  id: string
  name: string
  scene: Scene
}

export interface ExportSettings {
  format: ExportFormat
  fps: Fps
  quality: Quality
}

/** A looping scene is exported for about this long (whole laps), so a 2 s loop makes a 6 s video. */
export const LOOP_TARGET_MS = 6000
/** High quality uses this much more data than Standard. */
export const HIGH_QUALITY_FACTOR = 1.6

/** How many laps go into the video: one for a motion that plays once, about 6 s of whole laps for one that loops. */
export function lapsFor(scene: Scene): number {
  const lap = sceneLapMs(scene)
  if (!scene.paths.some((p) => p.motion.loop) || lap <= 0) return 1
  return Math.max(1, Math.round(LOOP_TARGET_MS / lap))
}

/** The plan of one scene's video. */
export function planFor(scene: Scene, settings: Pick<ExportSettings, 'fps'>): ExportPlan {
  return planExport(scene, { fps: settings.fps, loops: lapsFor(scene) })
}

/** The size's plain name (R9.1): "Reel 9:16", or "Custom size" for any other size. */
export function sizeName(w: number, h: number): string {
  const names: Record<FormatId, string> = { reel: 'Reel 9:16', post: 'Post 4:5', wide: 'Wide 16:9' }
  const id = (Object.keys(FORMAT_SIZES) as FormatId[]).find((f) => FORMAT_SIZES[f].width === w && FORMAT_SIZES[f].height === h)
  return id ? names[id] : 'Custom size'
}

/** The MP4 bitrate for the quality. */
export function bitrateFor(w: number, h: number, fps: number, quality: Quality): number {
  return Math.round(suggestedBitrate(w, h, fps) * (quality === 'high' ? HIGH_QUALITY_FACTOR : 1))
}

/** The expected file size in bytes of every scene together: MP4 from the bitrate; GIF a rough 0.12 bytes per pixel per frame. */
export function expectedBytes(scenes: readonly Scene[], settings: ExportSettings): number {
  let total = 0
  for (const s of scenes) {
    const plan = planFor(s, settings)
    if (settings.format === 'mp4') {
      total += (bitrateFor(plan.width, plan.height, plan.fps, settings.quality) * plan.durationMs) / 1000 / 8
    } else {
      const k = Math.min(1, GIF_MAX_SIDE / Math.max(plan.width, plan.height))
      const fps = Math.min(GIF_MAX_FPS, plan.fps)
      total += plan.width * k * plan.height * k * ((plan.durationMs / 1000) * fps) * (settings.quality === 'high' ? 0.16 : 0.12)
    }
  }
  return total
}

/** "About 4 MB" (at least "About 1 MB"; under 1 MB in KB). */
export function sizeLabel(bytes: number): string {
  if (bytes < 1_000_000) return `About ${Math.max(1, Math.round(bytes / 1000))} KB`
  return `About ${Math.round(bytes / 1_000_000)} MB`
}

/** "about 10 seconds left" from what has been done so far. */
export function timeLeftLabel(elapsedMs: number, done: number, total: number): string {
  if (done <= 0 || total <= done) return 'almost done'
  const s = Math.max(1, Math.round(((elapsedMs / done) * (total - done)) / 1000))
  return s === 1 ? 'about 1 second left' : `about ${s} seconds left`
}

/** The file name: one scene keeps the plain name; with several, the scene's name goes first. */
export function fileNameFor(plan: ExportPlan, format: ExportFormat, sceneName: string, several: boolean): string {
  const base = exportFileName(plan, format)
  if (!several) return base
  const slug = sceneName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scene'
  return `${slug}-${base}`
}

/** The pieces an export needs. Tests pass fakes. */
export interface ExportDeps {
  detect(width: number, height: number, fps: number): Promise<ExportSupport>
  mp4(scene: Scene, options: Mp4Options): Promise<ExportResult>
  gif(scene: Scene, options: ExportOptions & RunOptions): Promise<ExportResult>
  now(): number
}

export const realDeps: ExportDeps = {
  detect: (w, h, fps) => detectExport(w, h, fps),
  mp4: (scene, options) => exportMp4(scene, options),
  gif: (scene, options) => exportGif(scene, options),
  now: () => performance.now(),
}

export interface Rendered {
  fileName: string
  blob: Blob
  /** What was made: size, frame rate and length (the done window's spec sheet). */
  plan?: ExportPlan
  /** The scene it came from. */
  sceneId?: string
}

export type JobResult = { status: 'done'; files: Rendered[] } | { status: 'cancelled' } | { status: 'unavailable'; message: string } | { status: 'error'; message: string }

/**
 * Renders every scene in order, each to its own file, with the same render code as the preview (Spec 1). Progress counts
 * frames across all scenes. Nothing is saved here: the files are handed back for "Download" (R9.4). Cancel stops at once.
 */
export async function runExportJob(
  scenes: readonly ExportScene[],
  settings: ExportSettings,
  images: ImageStore,
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void,
  deps: ExportDeps = realDeps,
): Promise<JobResult> {
  const plans = scenes.map((s) => planFor(s.scene, settings))
  const counts = plans.map((p) => (settings.format === 'gif' ? Math.max(1, Math.round((p.durationMs * Math.min(GIF_MAX_FPS, p.fps)) / 1000)) : p.frameCount))
  const total = counts.reduce((a, b) => a + b, 0)
  const several = scenes.length > 1
  const files: Rendered[] = []
  let before = 0
  onProgress(0, total)
  try {
    for (let i = 0; i < scenes.length; i++) {
      if (signal.aborted) return { status: 'cancelled' }
      const item = scenes[i] as ExportScene
      const plan = plans[i] as ExportPlan
      const base = before
      const progress = (p: { frame: number; total: number }) => onProgress(base + Math.min(p.frame, counts[i] as number), total)
      const options = { fps: settings.fps, loops: plan.loops, images, signal, onProgress: progress }
      let result: ExportResult
      if (settings.format === 'mp4') {
        const support = await deps.detect(plan.width, plan.height, settings.fps)
        if (support.kind !== 'mp4') return { status: 'unavailable', message: support.message }
        result = await deps.mp4(item.scene, { ...options, codec: support.codec, bitrate: bitrateFor(plan.width, plan.height, plan.fps, settings.quality) })
      } else {
        result = await deps.gif(item.scene, options)
      }
      if (result.status === 'cancelled') return { status: 'cancelled' }
      if (result.status === 'error') return { status: 'error', message: result.message }
      files.push({ fileName: fileNameFor(result.plan, settings.format, item.name, several), blob: result.blob, plan: result.plan, sceneId: item.id })
      before += counts[i] as number
      onProgress(before, total)
    }
    return { status: 'done', files }
  } catch (e) {
    return { status: 'error', message: e instanceof Error && e.message ? e.message : 'The export stopped unexpectedly.' }
  }
}
