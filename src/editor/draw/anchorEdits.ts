import type { Anchor, Path, Point } from '../../engine'
import type { Scene } from '../../render/scene'
import { updatePath } from '../../store/documentEdits'
import type { SceneEdit } from '../../store/documentEdits'
import { flatten, handleOrUndefined, nearestOnCurve, splitSegmentAt } from './bezier'
import { mergeSegments } from './fitCurve'

/** The fewest points a path may have: two when open, three when closed. */
export function minAnchors(closed: boolean): number {
  return closed ? 3 : 2
}

/** The curve of a path, or null when it has no editable points (plain or freehand). */
export function curveOf(path: Path): { anchors: Anchor[]; closed: boolean } | null {
  return path.source?.kind === 'curve' ? { anchors: path.source.anchors, closed: path.source.closed } : null
}

/** The path with new anchors. `points` is rewritten from them in the same step, so the two never disagree. Pauses keep their fractions. */

const finite = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.y)
const len = (p: Point) => Math.hypot(p.x, p.y)

function clean(a: Anchor): Anchor {
  const out: Anchor = { p: a.p, smooth: a.smooth }
  const i = a.in ? handleOrUndefined(a.in) : undefined
  const o = a.out ? handleOrUndefined(a.out) : undefined
  if (i) out.in = i
  if (o) out.out = o
  return out
}

/** The path with new anchors. `points` is rewritten from them in the same step, so the two never disagree. Pauses keep their fractions. Zero-length handles are dropped. */
export function withCurve(path: Path, anchors: readonly Anchor[], closed: boolean): Path {
  const tidy = anchors.map(clean)
  return { ...path, points: flatten(tidy, closed), source: { kind: 'curve', anchors: tidy, closed } }
}

/** Changes the curve of one path. Unknown path, no curve, or no change: the same scene comes back. */
function editCurve(pathId: string, change: (anchors: readonly Anchor[], closed: boolean) => Anchor[] | null): SceneEdit {
  return (scene: Scene) =>
    updatePath(scene, pathId, (path) => {
      const curve = curveOf(path)
      if (!curve) return path
      const next = change(curve.anchors, curve.closed)
      if (!next) return path
      return withCurve(path, next, curve.closed)
    })
}

/** Moves one point to `to`, its handles with it. */
export function moveAnchor(pathId: string, index: number, to: Point): SceneEdit {
  return editCurve(pathId, (anchors) => {
    const a = anchors[index]
    if (!a || !finite(to) || (a.p.x === to.x && a.p.y === to.y)) return null
    return anchors.map((b, k) => (k === index ? { ...b, p: to } : b))
  })
}

/**
 * Sets one handle (an offset from its point). On a smooth point the other handle turns to stay in line and keeps its own length.
 * `breakPair` (Alt-drag) moves this handle alone and makes the point a corner.
 */
export function moveHandle(pathId: string, index: number, which: 'in' | 'out', offset: Point, breakPair = false): SceneEdit {
  return editCurve(pathId, (anchors) => {
    const a = anchors[index]
    if (!a || !finite(offset)) return null
    const other = which === 'in' ? 'out' : 'in'
    const next: Anchor = { ...a, [which]: offset }
    if (breakPair) next.smooth = false
    else if (a.smooth) {
      const o = a[other]
      const l = len(offset)
      if (o && l > 0) {
        const keep = len(o)
        next[other] = { x: (-offset.x / l) * keep, y: (-offset.y / l) * keep }
      }
    }
    const same = JSON.stringify(clean(next)) === JSON.stringify(clean(a))
    return same ? null : anchors.map((b, k) => (k === index ? next : b))
  })
}

/**
 * Switches one point between corner and smooth (Alt-click). Smooth gives it handles in line with its neighbours, a third of the
 * way to each. Corner keeps the handles where they are, no longer linked.
 */
export function setSmooth(pathId: string, index: number, smooth: boolean): SceneEdit {
  return editCurve(pathId, (anchors, closed) => {
    const a = anchors[index]
    if (!a || a.smooth === smooth) return null
    if (!smooth) return anchors.map((b, k) => (k === index ? { ...b, smooth: false } : b))
    const n = anchors.length
    const prev = index > 0 ? anchors[index - 1] : closed ? anchors[n - 1] : undefined
    const next = index < n - 1 ? anchors[index + 1] : closed ? anchors[0] : undefined
    const from = prev ? prev.p : a.p
    const to = next ? next.p : a.p
    const dir = { x: to.x - from.x, y: to.y - from.y }
    const d = len(dir)
    if (d === 0) return anchors.map((b, k) => (k === index ? { ...b, smooth: true } : b))
    const u = { x: dir.x / d, y: dir.y / d }
    const lin = prev ? Math.hypot(prev.p.x - a.p.x, prev.p.y - a.p.y) / 3 : 0
    const lout = next ? Math.hypot(next.p.x - a.p.x, next.p.y - a.p.y) / 3 : 0
    const made: Anchor = { p: a.p, smooth: true }
    if (lin > 0) made.in = { x: -u.x * lin, y: -u.y * lin }
    if (lout > 0) made.out = { x: u.x * lout, y: u.y * lout }
    return anchors.map((b, k) => (k === index ? made : b))
  })
}

/** Adds a point on segment `segment` at `t` (0-1 inside it). The shape does not change. */
export function addAnchorAt(pathId: string, segment: number, t: number): SceneEdit {
  return editCurve(pathId, (anchors, closed) => {
    const segments = closed ? anchors.length : anchors.length - 1
    if (!Number.isInteger(segment) || segment < 0 || segment >= segments || !(t > 0 && t < 1)) return null
    const { a, m, b } = splitSegmentAt(anchors, closed, segment, t)
    const next = [...anchors]
    next[segment] = a
    const bIndex = closed && segment === anchors.length - 1 ? 0 : segment + 1
    next[bIndex] = b
    next.splice(segment + 1, 0, m)
    return next
  })
}

/** Adds a point at the place on the curve nearest to `p` (Add point sub-tool). Nothing when it is an existing point's place. */
export function addAnchorNear(pathId: string, p: Point): SceneEdit {
  return (scene) => {
    const path = scene.paths.find((q) => q.id === pathId)
    const curve = path ? curveOf(path) : null
    if (!curve) return scene
    const hit = nearestOnCurve(curve.anchors, curve.closed, p)
    if (!hit) return scene
    return addAnchorAt(pathId, hit.segment, hit.t)(scene)
  }
}

/**
 * Removes one point (Remove point, Delete key). Its two segments become one curve that keeps the old shape: exactly when the
 * point was added on that curve, closely otherwise. Never below two points (open) or three (closed).
 */
export function removeAnchor(pathId: string, index: number): SceneEdit {
  return editCurve(pathId, (anchors, closed) => {
    const n = anchors.length
    if (index < 0 || index >= n || n <= minAnchors(closed)) return null
    if (!closed && (index === 0 || index === n - 1)) return anchors.filter((_, k) => k !== index)
    const pi = (index - 1 + n) % n
    const ni = (index + 1) % n
    const merged = mergeSegments(anchors[pi], anchors[index], anchors[ni])
    const prev: Anchor = { ...anchors[pi] }
    const next: Anchor = { ...anchors[ni] }
    delete prev.out
    delete next.in
    if (merged.out) prev.out = merged.out
    if (merged.in) next.in = merged.in
    return anchors.map((b, k) => (k === pi ? prev : k === ni ? next : b)).filter((_, k) => k !== index)
  })
}
