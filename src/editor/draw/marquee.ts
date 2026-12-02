import type { Point } from '../../engine'
import type { Scene } from '../../render/scene'
import type { Bounds } from './transformPath'

/** The rectangle between two corners, in any order. */
export function rectFrom(a: Point, b: Point): Bounds {
  return { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), right: Math.max(a.x, b.x), bottom: Math.max(a.y, b.y) }
}

const inside = (p: Point, r: Bounds) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom

/** True when the segment a-b passes through the rectangle (Liang-Barsky clipping). */
export function segmentTouches(a: Point, b: Point, r: Bounds): boolean {
  if (inside(a, r) || inside(b, r)) return true
  const dx = b.x - a.x
  const dy = b.y - a.y
  let t0 = 0
  let t1 = 1
  const edges: [number, number][] = [
    [-dx, a.x - r.left],
    [dx, r.right - a.x],
    [-dy, a.y - r.top],
    [dy, r.bottom - a.y],
  ]
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false
      continue
    }
    const t = q / p
    if (p < 0) t0 = Math.max(t0, t)
    else t1 = Math.min(t1, t)
    if (t0 > t1) return false
  }
  return true
}

/** True when the line through `points` touches the rectangle anywhere. */
export function lineTouches(points: readonly Point[], r: Bounds): boolean {
  if (points.length === 1) return inside(points[0] as Point, r)
  for (let i = 1; i < points.length; i++) if (segmentTouches(points[i - 1] as Point, points[i] as Point, r)) return true
  return false
}

/** The selection rectangle (James, 2026-11-25): the ids of every visible path whose line it touches, in layer order. */
export function pathsInRect(scene: Scene, r: Bounds, hidden: ReadonlySet<string>): string[] {
  return scene.paths.filter((p) => !hidden.has(p.id) && (p.spot ? inside(p.points[0] as Point, r) : lineTouches(p.points, r))).map((p) => p.id)
}
