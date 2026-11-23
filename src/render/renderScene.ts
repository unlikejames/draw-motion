import { normalizePauses, pointAt, preparePath, smoothedPose } from '../engine'
import type { Path, Pose, PoseCache, PreparedPath } from '../engine'
import { drawObject } from './drawObject'
import type { Ctx2D } from './drawObject'
import type { ImageStore } from './imageStore'
import { withoutHidden } from './scene'
import type { Scene } from './scene'

export interface RenderOptions {
  /** Canvas pixels per scene pixel. 1 for export, below 1 for a scaled-down preview. */
  scale: number
  /** True on the dev page preview, false in export. */
  showPaths: boolean
  images: ImageStore
  /** Preview pixels per scene pixel for sizing the guide, when it differs from `scale` (a sharp canvas on a dense screen). Default: `scale`. */
  guideScale?: number
  /** Hidden layers: these paths draw nothing at all (no line, no pause markers, no objects), in the preview and in the export. */
  hiddenPathIds?: ReadonlySet<string>
  /** Optional. Pass one for playback or export so smoothing only runs the new steps. */
  cache?: PoseCache
}

const GUIDE_COLOR = '#6366F1'
const GUIDE_RIM = '#FFFFFF'

/**
 * Draws one path's guide: the line, a hollow ring at the start, a dot at the end, and a marker for each
 * pause point. No text. Sizes are in screen pixels (`unit` = 1 / scale), so the guide looks the same at any preview size.
 */
function drawPathGuide(ctx: Ctx2D, path: Path, prepared: PreparedPath, unit: number): void {
  if (path.points.length < 2) return
  const first = path.points[0]
  const last = path.points[path.points.length - 1]
  ctx.save()
  ctx.strokeStyle = GUIDE_COLOR
  ctx.lineWidth = 3 * unit
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  path.points.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
  ctx.stroke()
  if (first) {
    ctx.fillStyle = GUIDE_RIM
    ctx.beginPath()
    ctx.arc(first.x, first.y, 6 * unit, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  if (last) {
    ctx.fillStyle = GUIDE_COLOR
    ctx.beginPath()
    ctx.arc(last.x, last.y, 6 * unit, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const stop of normalizePauses(path.pauses)) {
    const { x, y } = pointAt(prepared, stop.at)
    ctx.fillStyle = GUIDE_COLOR
    ctx.strokeStyle = GUIDE_RIM
    ctx.lineWidth = 2 * unit
    ctx.beginPath()
    ctx.arc(x, y, 13 * unit, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = GUIDE_RIM
    ctx.fillRect(x - 5 * unit, y - 6 * unit, 3.5 * unit, 12 * unit)
    ctx.fillRect(x + 1.5 * unit, y - 6 * unit, 3.5 * unit, 12 * unit)
  }
  ctx.restore()
}

/**
 * Draws one moment (`t` in ms) of the scene. Used by playback and by export, so both look the same.
 * Never throws: a missing image becomes a placeholder.
 */
export function renderScene(ctx: Ctx2D, fullScene: Scene, t: number, options: RenderOptions): void {
  const { scale, showPaths, images, cache, hiddenPathIds, guideScale } = options
  // A hidden layer is left out completely: its line, its pause markers and its objects.
  const scene = withoutHidden(fullScene, hiddenPathIds)
  const guide = guideScale ?? scale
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
      if (p) drawPathGuide(ctx, path, p, guide > 0 ? 1 / guide : 1)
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
