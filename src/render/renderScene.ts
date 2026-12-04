import { appearanceAt, hasAppearance, normalizePauses, pointAt, preparePath, smoothedPose, spotAt } from '../engine'
import type { AppearanceState, Path, Pose, PoseCache, PreparedPath } from '../engine'
import { drawObject, objectSize } from './drawObject'
import { fillBackground } from './fill'
import { PATH_LINE_COLOR, pathLineColour } from './lineColour'
import type { Ctx2D } from './drawObject'
import type { ImageStore } from './imageStore'
import { objectsOnPath, withoutHidden } from './scene'
import type { MotionObject, Scene } from './scene'

export interface RenderOptions {
  /** Only these paths show their pause markers (the editor: the selected ones, James 2 Dec). Absent: every path's. */
  pausesFor?: ReadonlySet<string>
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
  /** The selected paths (preview only): their lines are drawn on top of the objects; every other line is under them. */
  raisedPathIds?: ReadonlySet<string>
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
 * Draws one path's line: 1.5 px, dashed, one stroke in its colour (white on a background close to that purple), no
 * outline, no start dot or end arrow (James, 2026-11-25 and 2026-11-27). Sizes are in screen pixels (`unit` = 1 / scale).
 */
function drawPathLine(ctx: Ctx2D, path: Path, unit: number, alpha = 1, lineColour = GUIDE_COLOR): void {
  if (path.points.length < 2) return
  ctx.save()
  if (alpha !== 1) ctx.globalAlpha = alpha
  ctx.strokeStyle = lineColour
  ctx.lineWidth = LINE_WIDTH * unit
  ctx.lineJoin = 'round'
  ctx.lineCap = 'butt'
  ctx.setLineDash(LINE_DASH.map((d) => d * unit))
  ctx.beginPath()
  path.points.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
  ctx.stroke()
  ctx.setLineDash([])
  ctx.restore()
}

/**
 * Draws a marker for each of a path's pause points (Figma 260:5790: a 26px disc with a 2.5px white rim and two 3 x 12
 * bars; the selected one is #1E1B4B). No text.
 */
function drawPauseMarkers(ctx: Ctx2D, path: Path, prepared: PreparedPath, unit: number, alpha = 1, selectedPauseIndex: number | null = null): void {
  if (path.points.length < 2 || path.pauses.length === 0) return
  ctx.save()
  if (alpha !== 1) ctx.globalAlpha = alpha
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

/**
 * Where an object is drawn at moment `t` (ms) and whether it is on screen then, worked out exactly as `renderScene` does
 * (the scene's own clock, the object's start, its look and Bigger in the middle). The editor uses it to pick and box only
 * what the preview shows (James, 2026-12-04). Null when the object or its path is missing.
 */
export function objectShownAt(scene: Scene, objectId: string, t: number): { pose: Pose; visible: boolean; scale: number } | null {
  const object = scene.objects.find((o) => o.id === objectId)
  const path = object ? scene.paths.find((p) => p.id === object.pathId) : undefined
  if (!object || !path) return null
  const slot = objectsOnPath(scene, path.id).findIndex((o) => o.id === objectId)
  const sceneMs = scene.duration !== undefined && scene.duration > 0 ? scene.duration * 1000 : Infinity
  const sceneT = Number.isFinite(sceneMs) && t > 0 ? t % sceneMs : t
  const look = hasAppearance(object.look) ? appearanceAt(object.look, sceneT, sceneMs) : undefined
  const ownT = look ? Math.max(0, sceneT - Math.max(0, object.look?.startAt ?? 0) * 1000) : sceneT
  const pose = smoothedPose(facingVersion(path), preparePath(path.points), slot, ownT, object.id)
  const visible = look ? look.visible && look.opacity > 0.01 : true
  const scale = (look?.scale ?? 1) * (object.middleSize !== undefined ? middleSizeAt(object.middleSize, pose.x, scene.width) : 1)
  return { pose, visible, scale }
}

/**
 * Bigger in the middle: the size factor at x, from 1 at the scene's left and right edges (and beyond) to `middle` at its centre,
 * eased so it swells smoothly through the middle.
 */
export function middleSizeAt(middle: number, x: number, width: number): number {
  if (!(width > 0) || !Number.isFinite(middle) || middle === 1) return 1
  const near = Math.max(0, 1 - Math.abs(x - width / 2) / (width / 2))
  const eased = near * near * (3 - 2 * near)
  return 1 + (middle - 1) * eased
}

/** Its look with Bigger in the middle applied (a plain look is made for an object that has none). */
function withMiddleSize(object: MotionObject, pose: Pose, width: number, look: AppearanceState | undefined): AppearanceState | undefined {
  if (object.middleSize === undefined || object.middleSize === 1) return look
  const k = middleSizeAt(object.middleSize, pose.x, width)
  const base: AppearanceState = look ?? { visible: true, opacity: 1, scale: 1, wipe: { left: 1, up: 1 } }
  return { ...base, scale: base.scale * k }
}

/** True when a path runs mostly right to left, so text curved along it is laid the other way round to stay readable. */
export function readsBackwards(path: Path): boolean {
  const first = path.points[0]
  const last = path.points[path.points.length - 1]
  return !!first && !!last && last.x < first.x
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
  const { scale, showPaths, images, cache, hiddenPathIds, guideScale, focusPathId, origin, selectedPause, raisedPathIds, pausesFor } = options
  // A hidden layer is left out completely: its line, its pause markers and its objects.
  const scene = withoutHidden(fullScene, hiddenPathIds)
  // A scene with a duration (the AI's) has one clock that repeats: everything on screen is the same on every lap.
  const sceneMs = scene.duration !== undefined && scene.duration > 0 ? scene.duration * 1000 : Infinity
  const sceneT = Number.isFinite(sceneMs) && t > 0 ? t % sceneMs : t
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
  // While editing (James, 2026-11-27; replaces "every line on top" of 2026-11-26): a path's line sits under its objects,
  // except the selected path's (and the one being drawn), which comes on top of everything. The export draws no lines.
  const lineColour = pathLineColour(scene.background)
  const fade = (path: Path) => (focusPathId === undefined || focusPathId === path.id ? 1 : GUIDE_FADE)
  const raised = (path: Path) => path.id === focusPathId || (raisedPathIds?.has(path.id) ?? false)
  const shown = showPaths ? layers.filter(({ path }) => path.showLine !== false && !path.spot) : []
  // each line sits directly under its own path's objects, not under everything (James, 3 Dec): a lower layer's picture
  // never hides a higher layer's line
  const lined = new Set(shown.map(({ path }) => path.id))
  for (const { path, prepared } of layers) {
    if (lined.has(path.id) && !raised(path)) drawPathLine(ctx, path, unit, fade(path), lineColour)
    // Face direction is per object (Spec 4). The pose is always worked out facing the path (the same path object every
    // frame, so the smoothing cache keeps running); an object that stays upright just leaves the angle out.
    const facingPath = facingVersion(path)
    objectsOnPath(scene, path.id).forEach((object, slot) => {
      // its look (when it is there, how it arrives and leaves); its ride along the path starts when it appears
      const look = hasAppearance(object.look) ? appearanceAt(object.look, sceneT, sceneMs) : undefined
      if (look && !look.visible) return
      const ownT = look ? Math.max(0, sceneT - Math.max(0, object.look?.startAt ?? 0) * 1000) : sceneT
      const pose: Pose = cache ? cache.smoothedPose(facingPath, prepared, slot, ownT, object.id) : smoothedPose(facingPath, prepared, slot, ownT, object.id)
      // on the spot runs on the scene's clock, so a whole number of loops fits a looping scene
      const spot = object.spot ? spotAt(object.spot, sceneT, sceneMs, object.spot.kind === 'bob' ? objectSize(ctx, object).height : 0) : undefined
      const childSpot =
        object.kind === 'group' && object.children.some((c) => c.spot)
          ? (c: MotionObject) => (c.spot ? spotAt(c.spot, sceneT, sceneMs, c.spot.kind === 'bob' ? objectSize(ctx, c).height : 0) : undefined)
          : undefined
      // curve along the path: the letters follow the line (a path drawn right to left lays them the other way, never upside down)
      const along = object.kind === 'text' && object.curve && !path.spot ? { prepared, reversed: readsBackwards(path) } : undefined
      const sized = withMiddleSize(object, pose, scene.width, look)
      drawObject(ctx, object, pose, images, object.faceDirection ?? path.motion.faceDirection, sized, spot, childSpot, along)
    })
  }
  // The selected path's line on top of every object; then every pause marker, on top as before (James, 2026-11-26), so a
  // big picture never covers a marker and a click on one always picks it. "Show line" off hides a path's line and markers.
  for (const { path } of shown) if (raised(path)) drawPathLine(ctx, path, unit, fade(path), lineColour)
  for (const { path, prepared } of shown) if (!pausesFor || pausesFor.has(path.id)) drawPauseMarkers(ctx, path, prepared, unit, fade(path), selectedPause?.pathId === path.id ? selectedPause.index : null)
  ctx.restore()
}
