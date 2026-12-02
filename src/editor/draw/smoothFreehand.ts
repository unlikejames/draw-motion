import type { Point } from '../../engine'

const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t))
}

/** Drops equal neighbours (a held pointer adds the same point again and again). */
export function dedupe(points: readonly Point[]): Point[] {
  return points.filter((p, k) => k === 0 || !same(p, points[k - 1]))
}

/**
 * Ramer-Douglas-Peucker: keeps the points that matter. Every dropped point lies within `tolerance` of the result.
 * The first and last point are always kept. Done with a stack, so a long drag cannot overflow the call stack.
 */
export function simplify(points: readonly Point[], tolerance: number): Point[] {
  const pts = dedupe(points)
  if (pts.length <= 2) return pts
  const keep = new Array<boolean>(pts.length).fill(false)
  keep[0] = true
  keep[pts.length - 1] = true
  const stack: [number, number][] = [[0, pts.length - 1]]
  while (stack.length > 0) {
    const [lo, hi] = stack.pop() as [number, number]
    let worst = -1
    let worstD = tolerance
    for (let k = lo + 1; k < hi; k++) {
      const d = distanceToSegment(pts[k], pts[lo], pts[hi])
      if (d > worstD) {
        worstD = d
        worst = k
      }
    }
    if (worst >= 0) {
      keep[worst] = true
      stack.push([lo, worst], [worst, hi])
    }
  }
  return pts.filter((_, k) => keep[k])
}

/** Chaikin corner cutting: rounds off the corners and keeps the first and last point exactly. */
export function cutCorners(points: readonly Point[], rounds = 2): Point[] {
  let pts = [...points]
  for (let r = 0; r < rounds; r++) {
    if (pts.length < 3) return pts
    const next: Point[] = [pts[0]]
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k]
      const b = pts[k + 1]
      if (k > 0) next.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y })
      if (k < pts.length - 2) next.push({ x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y })
    }
    next.push(pts[pts.length - 1])
    pts = next
  }
  return pts
}

/** The smoothed freehand line: wobble dropped, corners rounded, start and end exact. */
export function smoothFreehand(points: readonly Point[], tolerance: number): Point[] {
  return dedupe(cutCorners(simplify(points, tolerance), 2))
}

/** The Shift line: just the start and the end, turned to the nearest 45 degrees (flat, upright or diagonal, as in Figma and Canva). */
export function straightLine(start: Point, end: Point): Point[] {
  if (same(start, end)) return [start]
  const dx = end.x - start.x
  const dy = end.y - start.y
  const step = Math.PI / 4
  const a = Math.round(Math.atan2(dy, dx) / step) * step
  // the length along that direction, so the end stays under the pointer as near as it can
  const len = dx * Math.cos(a) + dy * Math.sin(a)
  const snapped = { x: start.x + len * Math.cos(a), y: start.y + len * Math.sin(a) }
  const tidy = (v: number) => Math.round(v * 1e6) / 1e6
  return [start, { x: tidy(snapped.x), y: tidy(snapped.y) }]
}

/** Total length of a line. */
export function lineLength(points: readonly Point[]): number {
  let total = 0
  for (let k = 1; k < points.length; k++) total += Math.hypot(points[k].x - points[k - 1].x, points[k].y - points[k - 1].y)
  return total
}
