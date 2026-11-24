import type { Anchor, Feel, MotionSettings, Path, Point } from '../../engine'
import type { Scene } from '../../render/scene'
import { withCurve } from './anchorEdits'
import { fitCurve } from './fitCurve'
import { dedupe, simplify } from './smoothFreehand'

/** How close (in screen pixels) the fitted curve stays to the drawn line. */
export const FIT_SCREEN_PX = 1.5
/** A line with more points than this is thinned before fitting. */
const MAX_POINTS_TO_FIT = 4000

export const NEW_PATH_MOTION: MotionSettings = { speed: 50, spacing: 20, loop: true, reverse: false, faceDirection: false, smoothness: 0.5 }
export const NEW_PATH_FEEL: Feel = 'glide'

/** The first `path-<n>` id that is not used in the scene. */
export function nextPathId(scene: Pick<Scene, 'paths'>): string {
  const used = new Set(scene.paths.map((p) => p.id))
  let n = 1
  while (used.has(`path-${n}`)) n++
  return `path-${n}`
}

/** A plain new path (no objects, no pauses) made from a curve. */
export function pathFromCurve(id: string, anchors: readonly Anchor[], closed: boolean): Path {
  const blank: Path = { id, points: [], pauses: [], feel: NEW_PATH_FEEL, motion: { ...NEW_PATH_MOTION } }
  return withCurve(blank, anchors, closed)
}

/** The fit tolerance in scene units for a line drawn at `zoom` (screen pixels per scene unit). */
export function fitTolerance(zoom: number): number {
  return FIT_SCREEN_PX / (zoom > 0 && Number.isFinite(zoom) ? zoom : 1)
}

/**
 * The curve for a finished Freehand line: with Shift two corner points (start and end), otherwise the line fitted into a few
 * clean points with handles. Null when there is nothing to draw (fewer than two different points).
 */
export function freehandToCurve(points: readonly Point[], straight: boolean, zoom: number): Anchor[] | null {
  const clean = dedupe(points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)))
  if (clean.length < 2) return null
  if (straight) return [{ p: clean[0], smooth: false }, { p: clean[clean.length - 1], smooth: false }]
  const tolerance = fitTolerance(zoom)
  const input = clean.length > MAX_POINTS_TO_FIT ? simplify(clean, tolerance / 2) : clean
  const anchors = fitCurve(input, tolerance)
  return anchors.length >= 2 ? anchors : null
}
