import { normalizePauses, pointAt, preparePath, smoothedPose } from '../engine'
import type { Path, Pose, PoseCache, PreparedPath } from '../engine'
import { drawObject } from './drawObject'
import { fillBackground } from './fill'
import { PATH_LINE_COLOR, pathLineColour } from './lineColour'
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
  /** The selected pause point (preview only): its marker is filled with the darkest primary shade (Figma 260:5790 "Selected"). */
  selectedPause?: { pathId: string; index: number } | null
  /** Optional. Pass one for playback or export so smoothing only runs the new steps. */
  cache?: PoseCache
}

/** While a new path is drawn, the other lines drop to this opacity. */
export const GUIDE_FADE = 0.2
const GUIDE_COLOR = PATH_LINE_COLOR
const GUIDE_RIM = '#FFFFFF'
/** The path line in screen pixels: 1.5 px, dashed (James, 2026-11-27; was 2 px solid). */
export const LINE_WIDTH = 1.5
/** The dashes of the path line in screen pixels: 6 drawn, 4 gap. The pause markers are never dashed. */
export const LINE_DASH: readonly [number, number] = [6, 4]
/** A selected pause marker: Primary 950 (Figma "Pause point marker" 260:5790, Selected), no ring. */
export const MARKER_SELECTED = '#1E1B4B'

/**
 * Draws one path's guide: the line (1.5 px, dashed; no start dot or end arrow, James 2026-11-25 and 2026-11-27) and a marker for each
 * pause point (Figma 260:5790: a 26px disc with a 2.5px white rim and two 3 x 12 bars; the selected one is #1E1B4B).
 * No text. Sizes are in screen pixels (`unit` = 1 / scale), so the guide looks the same at any preview size.
 */
function drawPathGuide(ctx: Ctx2D, path: Path, prepared: PreparedPath, unit: number, alpha = 1, selectedPauseIndex: number | null = null, lineColour = GUIDE_COLOR): void {
  if (path.points.length < 2) return
  ctx.save()
  if (alpha !== 1) ctx.globalAlpha = alpha
  // one dashed stroke in the path's colour (white on a background close to that purple): no outline, no start dot, no
  // end arrow (James, 2026-11-27)
  ctx.strokeStyle = lineColour
  ctx.lineWidth = LINE_WIDTH * unit
  ctx.lineJoin = 'round'
  ctx.lineCap = 'butt'
  ctx.setLineDash(LINE_DASH.map((d) => d * unit))
  ctx.beginPath()
  path.points.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
  ctx.stroke()
  ctx.setLineDash([])
  const selectedPause = selectedPauseIndex === null ? undefined : path.pauses[selectedPauseIndex]
  const selectedAt = selectedPause ? Math.min(1, Math.max(0, selectedPause.at)) : null
  for (const stop of normalizePauses(path.pauses)) {
    const { x, y } = pointAt(prepared, stop.at)
    ctx.fillStyle = stop.at === selectedAt ? MARKER_SELECTED : GUIDE_COLOR
    ctx.strokeStyle = GUIDE_RIM
    ctx.lineWidth = 2.5 * unit
    ctx.beginPath()
    ctx.arc(x, y, 13 * unit, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = GUIDE_RIM
    ctx.fillRect(x - 4.5 * unit, y - 6 * unit, 3 * unit, 12 * unit)
    ctx.fillRect(x + 1.5 * unit, y - 6 * unit, 3 * unit, 12 * unit)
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
  const { scale, showPaths, images, cache, hiddenPathIds, guideScale, focusPathId, origin, selectedPause } = options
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

  // Layer order: the first path in the list is the top row of the Motion Stack, so its objects are drawn last, on top.
  const unit = guide > 0 ? 1 / guide : 1
  const layers = [...scene.paths].reverse().map((path) => ({ path, prepared: preparePath(path.points) }))
  for (const { path, prepared } of layers) {
    // Face direction is per object (Spec 4). The pose is always worked out facing the path (the same path object every
    // frame, so the smoothing cache keeps running); an object that stays upright just leaves the angle out.
    const facingPath = facingVersion(path)
    objectsOnPath(scene, path.id).forEach((object, slot) => {
      const pose: Pose = cache ? cache.smoothedPose(facingPath, prepared, slot, t, object.id) : smoothedPose(facingPath, prepared, slot, t, object.id)
      drawObject(ctx, object, pose, images, object.faceDirection ?? path.motion.faceDirection)
    })
  }
  // While editing, every path line and its pause markers come after all the objects, so a big picture never covers a
  // marker (James, 2026-11-26). Same layer order among the lines. The export (showPaths false) draws no lines at all.
  if (showPaths) {
    // worked out from the background each frame, so a new background colour switches the line at once
    const lineColour = pathLineColour(scene.background)
    for (const { path, prepared } of layers) {
      // "Show line" off hides just this path's line and pause markers; its objects still move.
      if (path.showLine === false) continue
      drawPathGuide(ctx, path, prepared, unit, focusPathId === undefined || focusPathId === path.id ? 1 : GUIDE_FADE, selectedPause?.pathId === path.id ? selectedPause.index : null, lineColour)
    }
  }
  ctx.restore()
}
