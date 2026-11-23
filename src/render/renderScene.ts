import { normalizePauses, pointAt, preparePath, smoothedPose } from '../engine'
import type { Path, Pose, PoseCache, PreparedPath } from '../engine'
import { drawObject } from './drawObject'
import type { Ctx2D } from './drawObject'
import type { ImageStore } from './imageStore'
import type { Scene } from './scene'

export interface RenderOptions {
  /** Canvas pixels per scene pixel. 1 for export, below 1 for a scaled-down preview. */
  scale: number
  /** True on the dev page preview, false in export. */
  showPaths: boolean
  images: ImageStore
  /** Optional. Pass one for playback or export so smoothing only runs the new steps. */
  cache?: PoseCache
}

const PATH_COLOR = '#6366F1'
const PAUSE_COLOR = '#F97316'

function drawPathGuide(ctx: Ctx2D, path: Path, prepared: PreparedPath): void {
  if (path.points.length < 2) return
  ctx.save()
  ctx.strokeStyle = PATH_COLOR
  ctx.lineWidth = 6
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  path.points.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
  ctx.stroke()
  for (const stop of normalizePauses(path.pauses)) {
    const { x, y } = pointAt(prepared, stop.at)
    ctx.fillStyle = PAUSE_COLOR
    ctx.beginPath()
    ctx.arc(x, y, 24, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(x - 9, y - 11, 6, 22)
    ctx.fillRect(x + 3, y - 11, 6, 22)
    ctx.fillStyle = PAUSE_COLOR
    ctx.font = '600 28px Inter, sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(`Pause ${Math.round(stop.ms / 100) / 10}s`, x + 34, y)
  }
  ctx.restore()
}

/**
 * Draws one moment (`t` in ms) of the scene. Used by playback and by export, so both look the same.
 * Never throws: a missing image becomes a placeholder.
 */
export function renderScene(ctx: Ctx2D, scene: Scene, t: number, options: RenderOptions): void {
  const { scale, showPaths, images, cache } = options
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.fillStyle = scene.background
  ctx.fillRect(0, 0, scene.width, scene.height)

  const prepared = new Map<string, PreparedPath>()
  const pathsById = new Map<string, Path>()
  for (const path of scene.paths) {
    pathsById.set(path.id, path)
    prepared.set(path.id, preparePath(path.points))
  }

  if (showPaths) {
    for (const path of scene.paths) {
      const p = prepared.get(path.id)
      if (p) drawPathGuide(ctx, path, p)
    }
  }

  const slots = new Map<string, number>()
  for (const object of scene.objects) {
    const path = pathsById.get(object.pathId)
    const prep = prepared.get(object.pathId)
    if (!path || !prep) continue
    const slot = slots.get(object.pathId) ?? 0
    slots.set(object.pathId, slot + 1)
    const pose: Pose = cache ? cache.smoothedPose(path, prep, slot, t, object.id) : smoothedPose(path, prep, slot, t, object.id)
    drawObject(ctx, object, pose, images)
  }
}
