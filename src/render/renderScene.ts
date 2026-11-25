import { normalizePauses, pointAt, preparePath, smoothedPose } from '../engine'
import type { Path, Pose, PoseCache, PreparedPath } from '../engine'
import { drawObject } from './drawObject'
import { fillBackground } from './fill'
import type { Ctx2D } from './drawObject'
import type { ImageStore } from './imageStore'
import { objectsOnPath, withoutHidden } from './scene'
import type { Scene } from './scene'

export interface RenderOptions {
  /** Canvas pixels per scene pixel. 1 for export, below 1 for a scaled-down preview. */
  scale: number
  /** True on the dev page preview, false in export. */
  showPaths: boolean
  images: ImageStore
  /** Where the scene's top-left corner sits on the canvas, in canvas pixels. Default 0, 0 (export and the old preview). Used by zoom and pan. */
  origin?: { x: number; y: number }
  /** Preview pixels per scene pixel for sizing the guide, when it differs from `scale` (a sharp canvas on a dense screen). Default: `scale`. */
  guideScale?: number
  /** Hidden layers: these paths draw nothing at all (no line, no pause markers, no objects), in the preview and in the export. */
  hiddenPathIds?: ReadonlySet<string>
  /**
   * The path being drawn (set by the drawing tools in Spec 3, not wired yet). While set, the lines and pause markers of every other
   * path are drawn at 20% opacity so the new line stands out. Objects are never faded.
   */
  focusPathId?: string
  /** Optional. Pass one for playback or export so smoothing only runs the new steps. */
  cache?: PoseCache
}

/** While a new path is drawn, the other lines drop to this opacity. */
export const GUIDE_FADE = 0.2
const GUIDE_COLOR = '#6366F1'
const GUIDE_RIM = '#FFFFFF'

/**
 * Draws one path's guide: the line, a hollow ring at the start, a dot at the end, and a marker for each
 * pause point. No text. Sizes are in screen pixels (`unit` = 1 / scale), so the guide looks the same at any preview size.
 */
function drawPathGuide(ctx: Ctx2D, path: Path, prepared: PreparedPath, unit: number, alpha = 1): void {
  if (path.points.length < 2) return
  const first = path.points[0]
  const last = path.points[path.points.length - 1]
  ctx.save()
  if (alpha !== 1) ctx.globalAlpha = alpha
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

const facing = new WeakMap<Path, Path>()

/** The path with face direction on, the same object for the same path, so the smoothing cache is not restarted each frame. */
export function facingVersion(path: Path): Path {
  if (path.motion.faceDirection) return path
  let p = facing.get(path)
  if (!p) {
    p = { ...path, motion: { ...path.motion, faceDirection: true } }
    facing.set(path, p)
  }
  return p
}

/**
 * Draws one moment (`t` in ms) of the scene. Used by playback and by export, so both look the same.
 * Never throws: a missing image becomes a placeholder.
 */
export function renderScene(ctx: Ctx2D, fullScene: Scene, t: number, options: RenderOptions): void {
  const { scale, showPaths, images, cache, hiddenPathIds, guideScale, focusPathId, origin } = options
  // A hidden layer is left out completely: its line, its pause markers and its objects.
  const scene = withoutHidden(fullScene, hiddenPathIds)
  const guide = guideScale ?? scale
  ctx.setTransform(scale, 0, 0, scale, origin?.x ?? 0, origin?.y ?? 0)
  fillBackground(ctx, scene.background, scene.width, scene.height)

  // The scene is the video frame: nothing is painted outside it. In the exported video the canvas edge does this by itself;
  // in the preview the canvas is the whole workspace, so the scene rectangle is the clip. The clip is set in scene units,
  // so it follows any zoom and pan, and everything below (path lines, markers, objects) is cut at the scene's edge.
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, scene.width, scene.height)
  ctx.clip()

  // Layer order: the first path in the list is the top row of the Motion Stack, so it is drawn last, on top.
  // Each layer draws its own line and pause markers, then its objects (in their order on the path).
  const unit = guide > 0 ? 1 / guide : 1
  for (const path of [...scene.paths].reverse()) {
    const prepared = preparePath(path.points)
    // "Show line" off hides just this path's line and pause markers; the objects below still move.
    if (showPaths && path.showLine !== false) drawPathGuide(ctx, path, prepared, unit, focusPathId === undefined || focusPathId === path.id ? 1 : GUIDE_FADE)
    // Face direction is per object (Spec 4). The pose is always worked out facing the path (the same path object every
    // frame, so the smoothing cache keeps running); an object that stays upright just leaves the angle out.
    const facingPath = facingVersion(path)
    objectsOnPath(scene, path.id).forEach((object, slot) => {
      const pose: Pose = cache ? cache.smoothedPose(facingPath, prepared, slot, t, object.id) : smoothedPose(facingPath, prepared, slot, t, object.id)
      drawObject(ctx, object, pose, images, object.faceDirection ?? path.motion.faceDirection)
    })
  }
  ctx.restore()
}
