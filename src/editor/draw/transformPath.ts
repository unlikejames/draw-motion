import { scaledBy } from '../../store/objectEdits'
import type { Anchor, Path, Point } from '../../engine'
import type { MotionObject, Scene } from '../../render/scene'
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

/** The smallest an object may get when its path is resized, in scene units (shorter side; font size for text). */
export const MIN_OBJECT_SIZE = 8

/**
 * An object scaled by `s` with its path. It never goes below MIN_OBJECT_SIZE; one that is already smaller is not made
 * smaller (and not made bigger either). An image keeps its proportions.
 */
export function scaleObject(o: MotionObject, s: number): MotionObject {
  const k = (side: number) => (side > 0 ? Math.max(s, Math.min(1, MIN_OBJECT_SIZE / side)) : 1)
  if (o.kind === 'image') {
    const f = k(Math.min(o.width, o.height))
    return { ...o, width: o.width * f, height: o.height * f }
  }
  if (o.kind === 'shape') {
    const f = k(Math.min(o.size, o.height ?? o.size))
    return o.height === undefined ? { ...o, size: o.size * f } : { ...o, size: o.size * f, height: o.height * f }
  }
  if (o.kind === 'group') return scaledBy(o, s)
  return { ...o, fontSize: o.fontSize * k(o.fontSize) }
}

/** Turns a vector by `a` radians. */
export function turn(p: Point, a: number): Point {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}

/** The box of the points in the path's own turned frame (the points turned back by `angle`). */
export function localBounds(points: readonly Point[], angle: number): Bounds | null {
  return boundsOf(angle === 0 ? points : points.map((p) => turn(p, -angle)))
}

/** The Move box: centre (scene units), half width and half height in the turned frame, and its angle. */
export interface OrientedBox {
  center: Point
  hw: number
  hh: number
  angle: number
}

/** The Move box of a path turned by `angle`, `pad` scene units outside its points on every side. */
export function orientedBox(points: readonly Point[], angle: number, pad = 0): OrientedBox | null {
  const b = localBounds(points, angle)
  if (!b) return null
  const local = { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 }
  return { center: turn(local, angle), hw: (b.right - b.left) / 2 + pad, hh: (b.bottom - b.top) / 2 + pad, angle }
}

/** The four corners of the box: top-left, top-right, bottom-right, bottom-left (in the turned frame). */
export function boxCorners(box: OrientedBox): Point[] {
  return [
    { x: -box.hw, y: -box.hh },
    { x: box.hw, y: -box.hh },
    { x: box.hw, y: box.hh },
    { x: -box.hw, y: box.hh },
  ].map((c) => {
    const t = turn(c, box.angle)
    return { x: box.center.x + t.x, y: box.center.y + t.y }
  })
}

/** A point in the box's own frame, measured from its centre. */
export function toBoxFrame(box: OrientedBox, p: Point): Point {
  return turn({ x: p.x - box.center.x, y: p.y - box.center.y }, -box.angle)
}

/** An angle in (-PI, PI]. */
export function normalizeAngle(a: number): number {
  let x = a % (2 * Math.PI)
  if (x <= -Math.PI) x += 2 * Math.PI
  if (x > Math.PI) x -= 2 * Math.PI
  return x
}

/**
 * The whole path turned by `a` radians about `center`: points, curve points and handles. Pause points keep their
 * fractions (the path keeps its length). `rotation` remembers the total turn, so the Move box turns with the path.
 */
export function rotatePath(path: Path, center: Point, a: number): Path {
  const turned = mapPath(
    path,
    (p) => {
      const t = turn({ x: p.x - center.x, y: p.y - center.y }, a)
      return { x: center.x + t.x, y: center.y + t.y }
    },
    (h) => turn(h, a),
  )
  const r = normalizeAngle((path.rotation ?? 0) + a)
  if (Math.abs(r) < 1e-12) {
    const rest = { ...turned }
    delete rest.rotation
    return rest
  }
  return { ...turned, rotation: r }
}

/** Shift snaps the path's total turn to steps of this many degrees. */
export const SNAP_DEG = 15

/** The turn to apply to a path already turned by `from` for a drag of `delta` radians; with `snap` the result lands on 15 degrees. */
export function turnFor(from: number, delta: number, snap: boolean): number {
  if (!snap) return delta
  const step = (SNAP_DEG * Math.PI) / 180
  return Math.round((from + delta) / step) * step - from
}

/** Rotate edit: the path as it was at the start of the drag, turned by `delta` about `center` (snapped with Shift). */
export function rotatePathFrom(original: Path, center: Point, delta: number, snap = false): SceneEdit {
  return (scene) => {
    if (!Number.isFinite(delta) || !Number.isFinite(center.x) || !Number.isFinite(center.y)) return scene
    return replaceWith(rotatePath(original, center, turnFor(original.rotation ?? 0, delta, snap)))(scene)
  }
}

/** An edge line of the box. */
export type BoxSide = 'left' | 'right' | 'top' | 'bottom'

/**
 * The path stretched along one axis of its own (turned) frame: x by `sx` and y by `sy` about `origin` (a point in the turned
 * frame's scene coordinates). Handles stretch the same way, so the curve keeps its look.
 */
export function stretchPath(path: Path, origin: Point, sx: number, sy: number, angle: number): Path {
  const o = turn(origin, -angle)
  return mapPath(
    path,
    (p) => {
      const q = turn(p, -angle)
      return turn({ x: o.x + (q.x - o.x) * sx, y: o.y + (q.y - o.y) * sy }, angle)
    },
    (h) => {
      const q = turn(h, -angle)
      return turn({ x: q.x * sx, y: q.y * sy }, angle)
    },
  )
}

/** The stretch for a drag of `d` (along the side's axis) on a side of length `size`; never below MIN_PATH_SIZE (or the start size if smaller). */
function stretchFor(size: number, d: number): number {
  if (!(size > 0) || !Number.isFinite(d)) return 1
  const min = Math.min(1, MIN_PATH_SIZE / size)
  return Math.max(min, (size + d) / size)
}

/**
 * Side-stretch edit (James, 2026-11-25): the path as it was at the start of the drag, made wider or narrower (left or right
 * edge) or taller or shorter (top or bottom edge) by a drag of `d`; the opposite edge stays fixed. Only the path stretches:
 * its objects keep their own size and shape. A flat side (a straight line has no height) does not stretch.
 */
export function stretchPathFrom(original: Path, d: Point, side: BoxSide): SceneEdit {
  return (scene) => {
    const a = original.rotation ?? 0
    const box = localBounds(original.points, a)
    if (!box || !Number.isFinite(d.x) || !Number.isFinite(d.y)) return scene
    const local = turn(d, -a)
    const w = box.right - box.left
    const h = box.bottom - box.top
    let sx = 1
    let sy = 1
    let origin = { x: box.left, y: box.top }
    if (side === 'right') sx = stretchFor(w, local.x)
    else if (side === 'left') {
      sx = stretchFor(w, -local.x)
      origin = { x: box.right, y: box.top }
    } else if (side === 'bottom') sy = stretchFor(h, local.y)
    else {
      sy = stretchFor(h, -local.y)
      origin = { x: box.left, y: box.bottom }
    }
    if (sx === 1 && sy === 1) return scene
    return replaceWith(stretchPath(original, turn(origin, a), sx, sy, a))(scene)
  }
}

/** A corner of the box: 0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left (the order of `boxCorners`). */
export type BoxCorner = 0 | 1 | 2 | 3

/**
 * Resize edit: the path as it was at the start of the drag, scaled for a drag of `d` on `corner` of its (turned) box,
 * proportions kept; the opposite corner stays where it is (James, 2026-11-25: all four corners resize). Its objects (as
 * they were at the start of the drag) scale by the same factor.
 */
export function resizePathFrom(original: Path, d: Point, objects: readonly MotionObject[] = [], corner: BoxCorner = 2): SceneEdit {
  return (scene) => {
    const a = original.rotation ?? 0
    const box = localBounds(original.points, a)
    if (!box || !Number.isFinite(d.x) || !Number.isFinite(d.y)) return scene
    const right = corner === 1 || corner === 2
    const down = corner === 2 || corner === 3
    const local = turn(d, -a)
    const s = scaleForCornerDrag(box, { x: right ? local.x : -local.x, y: down ? local.y : -local.y })
    const origin = turn({ x: right ? box.left : box.right, y: down ? box.top : box.bottom }, a)
    const next = replaceWith(scalePath(original, origin, s))(scene)
    if (objects.length === 0) return next
    const scaled = new Map(objects.map((o) => [o.id, scaleObject(o, s)]))
    let changed = false
    const list = next.objects.map((o) => {
      const n = scaled.get(o.id)
      if (!n || JSON.stringify(n) === JSON.stringify(o)) return o
      changed = true
      return n
    })
    return changed ? { ...next, objects: list } : next
  }
}
