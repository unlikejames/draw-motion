import type { Path, Point } from '../../engine'
import type { Scene } from '../../render/scene'
import type { Draft } from '../../store/editorStore'
import { freehandToCurve, nextPathId, pathFromCurve } from '../draw/newPath'
import { lineLength, straightLine } from '../draw/smoothFreehand'

/** A new point is added only this far (screen pixels) from the last one. */
export const STEP_PX = 2
/** A drag shorter than this (screen pixels) adds nothing. */
export const MIN_LENGTH_PX = 4
/** A draft stops growing after this many points. */
export const MAX_DRAFT_POINTS = 5000
/** The id of the line being drawn when it is drawn as a temporary path. */
export const DRAFT_ID = '__draft__'

export function insideScene(p: Point, scene: Pick<Scene, 'width' | 'height'>): boolean {
  return p.x >= 0 && p.y >= 0 && p.x <= scene.width && p.y <= scene.height
}

function clampToScene(p: Point, scene: Pick<Scene, 'width' | 'height'>): Point {
  return { x: Math.min(scene.width, Math.max(0, p.x)), y: Math.min(scene.height, Math.max(0, p.y)) }
}

/** The start of a drag: a new draft, or null (with the red toast) when it starts outside the scene. */
export function startDraft(p: Point, scene: Pick<Scene, 'width' | 'height'>): Draft | null {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !insideScene(p, scene)) return null
  return { points: [p], straight: false }
}

/** The draft after the pointer moved to `p` (scene units). Outside the scene the point is clamped to the edge. */
export function extendDraft(draft: Draft, p: Point, straight: boolean, zoom: number, scene: Pick<Scene, 'width' | 'height'>): Draft {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return draft.straight === straight ? draft : { ...draft, straight }
  const q = clampToScene(p, scene)
  const last = draft.points[draft.points.length - 1]
  const far = Math.hypot(q.x - last.x, q.y - last.y) * zoom >= STEP_PX
  if (!far || draft.points.length >= MAX_DRAFT_POINTS) return draft.straight === straight ? draft : { ...draft, straight }
  return { points: [...draft.points, q], straight }
}

/** The line to show for a draft: the raw points, or with Shift a straight line from the start to the newest point. */
export function draftLine(draft: Draft): Point[] {
  const pts = draft.points
  if (!draft.straight) return pts
  return straightLine(pts[0], pts[pts.length - 1])
}

/** The draft as a temporary path, drawn by the normal render with the other lines faded. */
export function draftPath(draft: Draft): Path {
  return { id: DRAFT_ID, points: draftLine(draft), pauses: [], feel: 'glide', motion: { speed: 50, spacing: 0, loop: false, reverse: false, faceDirection: false, smoothness: 0 } }
}

/** The finished path for a draft, or null when the drag was too short. */
export function finishDraft(draft: Draft, zoom: number, scene: Pick<Scene, 'paths'>): Path | null {
  const line = draftLine(draft)
  if (lineLength(line) * zoom < MIN_LENGTH_PX) return null
  const anchors = freehandToCurve(line, draft.straight, zoom)
  return anchors ? pathFromCurve(nextPathId(scene), anchors, false) : null
}
