import type { Anchor, Point } from '../../engine'

/** How far (scene units) the flattened line may stray from the true curve. */
export const FLATNESS = 0.5
const MAX_DEPTH = 16

export type Cubic = readonly [Point, Point, Point, Point]

const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y })
const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

/** A handle offset that is (almost) zero counts as no handle. */
export function handleOrUndefined(v: Point): Point | undefined {
  return Math.hypot(v.x, v.y) < 1e-9 ? undefined : v
}

/** Number of segments of a curve with `count` anchors. */
export function segmentCount(count: number, closed: boolean): number {
  if (count < 2) return 0
  return closed ? count : count - 1
}

/** The four control points of the segment from anchor `i` to the next anchor. */
export function segmentCubic(anchors: readonly Anchor[], i: number, closed: boolean): Cubic {
  const a = anchors[i]
  const b = anchors[closed ? (i + 1) % anchors.length : i + 1]
  return [a.p, a.out ? add(a.p, a.out) : a.p, b.in ? add(b.p, b.in) : b.p, b.p]
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t))
}

/** Splits a cubic at t (de Casteljau). The two halves together are the same curve. */
export function splitCubic(c: Cubic, t: number): { left: Cubic; right: Cubic } {
  const ab = lerp(c[0], c[1], t)
  const bc = lerp(c[1], c[2], t)
  const cd = lerp(c[2], c[3], t)
  const abc = lerp(ab, bc, t)
  const bcd = lerp(bc, cd, t)
  const m = lerp(abc, bcd, t)
  return { left: [c[0], ab, abc, m], right: [m, bcd, cd, c[3]] }
}

export function cubicAt(c: Cubic, t: number): Point {
  const s = splitCubic(c, t)
  return s.left[3]
}

/** Points of one segment after its first point, up to and including its last. */
function flattenCubic(c: Cubic, flatness: number, depth: number, out: Point[]): void {
  const near = Math.max(distanceToSegment(c[1], c[0], c[3]), distanceToSegment(c[2], c[0], c[3]))
  if (near <= flatness || depth >= MAX_DEPTH) {
    out.push(c[3])
    return
  }
  const { left, right } = splitCubic(c, 0.5)
  flattenCubic(left, flatness, depth + 1, out)
  flattenCubic(right, flatness, depth + 1, out)
}

/**
 * The curve as a list of points for the engine: starts at the first anchor, and for a closed curve ends there again.
 * No two neighbours are equal. Deterministic, so preview and export agree.
 */
export function flatten(anchors: readonly Anchor[], closed: boolean, flatness = FLATNESS): Point[] {
  if (anchors.length === 0) return []
  const out: Point[] = [anchors[0].p]
  const segments = segmentCount(anchors.length, closed)
  for (let i = 0; i < segments; i++) flattenCubic(segmentCubic(anchors, i, closed), flatness, 0, out)
  return out.filter((p, k) => k === 0 || p.x !== out[k - 1].x || p.y !== out[k - 1].y)
}

export interface NearestOnPolyline {
  distance: number
  point: Point
  /** Fraction 0-1 of the total length at the nearest point: what a pause point stores as `at`. */
  at: number
}

/** The point of a polyline closest to `p`, as a fraction of its length (the engine's own measure). */
export function nearestOnPolyline(points: readonly Point[], p: Point): NearestOnPolyline | null {
  if (points.length === 0) return null
  if (points.length === 1) return { distance: Math.hypot(p.x - points[0].x, p.y - points[0].y), point: points[0], at: 0 }
  let total = 0
  const starts: number[] = [0]
  for (let k = 1; k < points.length; k++) {
    total += Math.hypot(points[k].x - points[k - 1].x, points[k].y - points[k - 1].y)
    starts.push(total)
  }
  let best: NearestOnPolyline = { distance: Infinity, point: points[0], at: 0 }
  for (let k = 1; k < points.length; k++) {
    const a = points[k - 1]
    const b = points[k]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len2 = dx * dx + dy * dy
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
    const q = { x: a.x + dx * t, y: a.y + dy * t }
    const d = Math.hypot(p.x - q.x, p.y - q.y)
    if (d < best.distance) best = { distance: d, point: q, at: total === 0 ? 0 : Math.min(1, Math.max(0, (starts[k - 1] + Math.sqrt(len2) * t) / total)) }
  }
  return best
}

export interface NearestOnCurve {
  /** Index of the anchor the segment starts at. */
  segment: number
  t: number
  point: Point
  distance: number
}

const SAMPLES = 32

/** The place on the curve closest to `p`: which segment and where in it. Samples, then refines. */
export function nearestOnCurve(anchors: readonly Anchor[], closed: boolean, p: Point): NearestOnCurve | null {
  const segments = segmentCount(anchors.length, closed)
  if (segments === 0) return null
  const dist = (q: Point) => Math.hypot(p.x - q.x, p.y - q.y)
  let best: NearestOnCurve = { segment: 0, t: 0, point: anchors[0].p, distance: dist(anchors[0].p) }
  for (let i = 0; i < segments; i++) {
    const c = segmentCubic(anchors, i, closed)
    let bestT = 0
    let bestD = Infinity
    for (let k = 0; k <= SAMPLES; k++) {
      const d = dist(cubicAt(c, k / SAMPLES))
      if (d < bestD) {
        bestD = d
        bestT = k / SAMPLES
      }
    }
    let lo = Math.max(0, bestT - 1 / SAMPLES)
    let hi = Math.min(1, bestT + 1 / SAMPLES)
    for (let k = 0; k < 30; k++) {
      const m1 = lo + (hi - lo) / 3
      const m2 = hi - (hi - lo) / 3
      if (dist(cubicAt(c, m1)) < dist(cubicAt(c, m2))) hi = m2
      else lo = m1
    }
    const t = (lo + hi) / 2
    const point = cubicAt(c, t)
    const d = dist(point)
    const keep = d <= bestD ? { t, point, d } : { t: bestT, point: cubicAt(c, bestT), d: bestD }
    if (keep.d < best.distance) best = { segment: i, t: keep.t, point: keep.point, distance: keep.d }
  }
  return best
}

/** Splits segment `segment` of the curve at `t`: returns the three anchors that replace the segment's two ends. The shape does not change. */
export function splitSegmentAt(anchors: readonly Anchor[], closed: boolean, segment: number, t: number): { a: Anchor; m: Anchor; b: Anchor } {
  const c = segmentCubic(anchors, segment, closed)
  const a0 = anchors[segment]
  const b0 = anchors[closed ? (segment + 1) % anchors.length : segment + 1]
  const { left, right } = splitCubic(c, t)
  const straight = !a0.out && !b0.in
  const sub = (p: Point, q: Point): Point => ({ x: q.x - p.x, y: q.y - p.y })
  const a: Anchor = { ...a0, out: straight ? undefined : handleOrUndefined(sub(left[0], left[1])) }
  const b: Anchor = { ...b0, in: straight ? undefined : handleOrUndefined(sub(right[3], right[2])) }
  if (a.out === undefined) delete a.out
  if (b.in === undefined) delete b.in
  const m: Anchor = straight
    ? { p: left[3], smooth: false }
    : { p: left[3], in: handleOrUndefined(sub(left[3], left[2])), out: handleOrUndefined(sub(right[0], right[1])), smooth: true }
  if (m.in === undefined) delete m.in
  if (m.out === undefined) delete m.out
  return { a, m, b }
}
