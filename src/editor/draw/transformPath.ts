import type { Anchor, Path, Point } from '../../engine'
import type { Scene } from '../../render/scene'
import { updatePath } from '../../store/documentEdits'
import type { SceneEdit } from '../../store/documentEdits'

/** The smallest a path may be resized to, on its shorter side (its longer side for a straight line), in scene units. */
export const MIN_PATH_SIZE = 24

export interface Bounds {
  left: number
  top: number
  right: number
  bottom: number
}

/** The box around the points (what the Move tool draws). Null for no points. */
export function boundsOf(points: readonly Point[]): Bounds | null {
  if (points.length === 0) return null
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const p of points) {
    left = Math.min(left, p.x)
    top = Math.min(top, p.y)
    right = Math.max(right, p.x)
    bottom = Math.max(bottom, p.y)
  }
  return { left, top, right, bottom }
}

type Map = (p: Point) => Point

function mapPath(path: Path, at: Map, handle: (h: Point) => Point): Path {
  const points = path.points.map(at)
  if (path.source?.kind !== 'curve') return { ...path, points }
  const anchors = path.source.anchors.map((a): Anchor => {
    const next: Anchor = { p: at(a.p), smooth: a.smooth }
    if (a.in) next.in = handle(a.in)
    if (a.out) next.out = handle(a.out)
    return next
  })
  return { ...path, points, source: { ...path.source, anchors } }
}

/** The whole path moved by `d`: points, curve points and (unchanged) handles. */
export function translatePath(path: Path, d: Point): Path {
  return mapPath(path, (p) => ({ x: p.x + d.x, y: p.y + d.y }), (h) => h)
}

/** The whole path scaled by `s` about `origin`. Same proportions, so every pause point stays at the same fraction. */
export function scalePath(path: Path, origin: Point, s: number): Path {
  return mapPath(
    path,
    (p) => ({ x: origin.x + (p.x - origin.x) * s, y: origin.y + (p.y - origin.y) * s }),
    (h) => ({ x: h.x * s, y: h.y * s }),
  )
}

/** `d` cut down so the centre of the box stays inside the scene. */
export function clampMove(box: Bounds, d: Point, scene: { width: number; height: number }): Point {
  const cx = (box.left + box.right) / 2
  const cy = (box.top + box.bottom) / 2
  const x = Math.min(scene.width, Math.max(0, cx + d.x)) - cx
  const y = Math.min(scene.height, Math.max(0, cy + d.y)) - cy
  return { x, y }
}

/** A scale that keeps the box at least MIN_PATH_SIZE on its shorter side (longer side for a line). Never below the start size if that is already smaller. */
export function clampScale(box: Bounds, s: number): number {
  const w = box.right - box.left
  const h = box.bottom - box.top
  const side = Math.min(w, h) > 0 ? Math.min(w, h) : Math.max(w, h)
  if (!(side > 0) || !Number.isFinite(s)) return 1
  const min = Math.min(1, MIN_PATH_SIZE / side)
  return Math.max(min, s)
}

/** The scale for a drag of the bottom-right corner by `d` (proportions kept: the larger stretch wins). */
export function scaleForCornerDrag(box: Bounds, d: Point): number {
  const w = box.right - box.left
  const h = box.bottom - box.top
  const sx = w > 0 ? (w + d.x) / w : 1
  const sy = h > 0 ? (h + d.y) / h : 1
  const s = w > 0 && h > 0 ? Math.max(sx, sy) : w > 0 ? sx : sy
  return clampScale(box, s)
}

/** Puts `next` in place of the path with the same id. A drag rebuilds from the path as it was when the drag began. */
function replaceWith(next: Path): SceneEdit {
  return (scene: Scene) => updatePath(scene, next.id, (p) => (JSON.stringify(p) === JSON.stringify(next) ? p : next))
}

/** Move edit: the path as it was at the start of the drag, moved by `d` (centre kept in the scene). */
export function movePathFrom(original: Path, d: Point): SceneEdit {
  return (scene) => {
    const box = boundsOf(original.points)
    if (!box || !Number.isFinite(d.x) || !Number.isFinite(d.y)) return scene
    return replaceWith(translatePath(original, clampMove(box, d, scene)))(scene)
  }
}

/** Resize edit: the path as it was at the start of the drag, scaled about its top-left corner for a corner drag of `d`. */
export function resizePathFrom(original: Path, d: Point): SceneEdit {
  return (scene) => {
    const box = boundsOf(original.points)
    if (!box || !Number.isFinite(d.x) || !Number.isFinite(d.y)) return scene
    return replaceWith(scalePath(original, { x: box.left, y: box.top }, scaleForCornerDrag(box, d)))(scene)
  }
}
