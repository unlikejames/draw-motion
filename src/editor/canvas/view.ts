/**
 * The view of the workspace: where the scene sits on screen and how big it is drawn.
 * A scene point p is drawn at screen point (p.x * scale + x, p.y * scale + y), in workspace pixels.
 * Only the scene (and the dot grid's positions) use the view. Everything else (panels, bars, line widths, markers,
 * click targets, outlines) is measured in screen pixels and never scales.
 */
export interface View {
  scale: number
  x: number
  y: number
}

export interface Point2 {
  x: number
  y: number
}

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

/** 10% to 800% of the scene's own size. */
export const MIN_SCALE = 0.1
export const MAX_SCALE = 8
/** Figma frame 02 shows a 1920 x 1080 scene at 658 x 370. That is the biggest "fit" draws it. */
export const FIT_MAX_SCALE = 658 / 1920
/** The label above the scene (15px) and the gap under it (8px). */
export const LABEL_SPACE = 23
/** Under the active scene: the line to jump to a moment and its two times (James, 2026-12-04: like a player). */
export const FOOT_SPACE = 44
/** One step of Cmd or Ctrl + plus or minus. */
export const ZOOM_STEP = 1.25

export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) return MIN_SCALE
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
}

/** The "fit" view: the scene (with its label above it) centred in the free area between the bars, never bigger than Figma's size. */
export function fitView(scene: { width: number; height: number }, region: Box, labelSpace = LABEL_SPACE, maxScale = FIT_MAX_SCALE, footSpace = 0): View {
  const room = { w: Math.max(1, region.width), h: Math.max(1, region.height - labelSpace - footSpace) }
  const scale = clampScale(Math.min(maxScale, room.w / Math.max(1, scene.width), room.h / Math.max(1, scene.height)))
  const blockHeight = labelSpace + scene.height * scale + footSpace
  return {
    scale,
    x: region.left + (region.width - scene.width * scale) / 2,
    y: region.top + (region.height - blockHeight) / 2 + labelSpace,
  }
}

export function sceneToScreen(view: View, p: Point2): Point2 {
  return { x: p.x * view.scale + view.x, y: p.y * view.scale + view.y }
}

/** A screen position (a click) to a position in the scene. */
export function screenToScene(view: View, p: Point2): Point2 {
  return { x: (p.x - view.x) / view.scale, y: (p.y - view.y) / view.scale }
}

/** Zooms by `factor` around `anchor` (a screen point): the scene point under the anchor stays under it. The scale stays within 10% to 800%. */
export function zoomAt(view: View, factor: number, anchor: Point2): View {
  if (!Number.isFinite(factor) || factor <= 0) return view
  const scale = clampScale(view.scale * factor)
  const k = scale / view.scale
  return { scale, x: anchor.x - (anchor.x - view.x) * k, y: anchor.y - (anchor.y - view.y) * k }
}

export function panBy(view: View, dx: number, dy: number): View {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return view
  return { ...view, x: view.x + dx, y: view.y + dy }
}

/** The zoom factor for one turn of the wheel or one pinch event (negative deltaY zooms in). Big wheel steps are capped. */
export function wheelFactor(deltaY: number): number {
  const d = Math.min(100, Math.max(-100, Number.isFinite(deltaY) ? deltaY : 0))
  return Math.exp(-d * 0.0075)
}

/**
 * The dot grid's three CSS values for a view. At fit they are 1, 0px and 0px, so the dots sit exactly as in Figma
 * (2px, every 32px, the first 12px from the top left). When the view zooms or moves, the spacing and the positions follow it;
 * the dot itself stays 2px.
 */
export function gridValues(view: View, fit: View): { zoom: number; x: number; y: number } {
  const zoom = view.scale / fit.scale
  return { zoom, x: view.x - fit.x * zoom, y: view.y - fit.y * zoom }
}
