import type { Point } from './types'

export interface PreparedPath {
  readonly points: readonly Point[]
  /** cumulative[k] = path length from point 0 to point k */
  readonly cumulative: Float64Array
  readonly total: number
}

/** How far ahead (as a path fraction) face direction looks. */
export const LOOKAHEAD = 0.01

function clamp01(v: number): number {
  if (!(v > 0)) return 0
  if (v > 1) return 1
  return v
}

/** Builds the cumulative arc length once. Reuse the result for every lookup. */
export function preparePath(points: readonly Point[]): PreparedPath {
  const cumulative = new Float64Array(points.length)
  let total = 0
  for (let k = 1; k < points.length; k++) {
    const a = points[k - 1]
    const b = points[k]
    total += Math.hypot(b.x - a.x, b.y - a.y)
    cumulative[k] = total
  }
  return { points, cumulative, total }
}

function isDegenerate(path: PreparedPath): boolean {
  return path.points.length < 2 || path.total === 0
}

/** Index k of the segment (k to k+1) that holds the arc length `target`. */
function segmentIndexAt(path: PreparedPath, target: number): number {
  let lo = 1
  let hi = path.points.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (path.cumulative[mid] >= target) hi = mid
    else lo = mid + 1
  }
  return lo - 1
}

/** Point at fraction f of the total length. Never throws. */
export function pointAt(path: PreparedPath, f: number): Point {
  const n = path.points.length
  if (n === 0) return { x: 0, y: 0 }
  const first = path.points[0]
  if (isDegenerate(path)) return { x: first.x, y: first.y }
  const ff = clamp01(f)
  if (ff <= 0) return { x: first.x, y: first.y }
  const last = path.points[n - 1]
  if (ff >= 1) return { x: last.x, y: last.y }
  const target = ff * path.total
  const k = segmentIndexAt(path, target)
  const a = path.points[k]
  const b = path.points[k + 1]
  const segLen = path.cumulative[k + 1] - path.cumulative[k]
  const r = segLen > 0 ? (target - path.cumulative[k]) / segLen : 0
  return { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r }
}

function vectorAngle(dx: number, dy: number, direction: 1 | -1): number {
  return Math.atan2(direction * dy, direction * dx)
}

function segmentLength(path: PreparedPath, k: number): number {
  return path.cumulative[k + 1] - path.cumulative[k]
}

function segmentAngle(path: PreparedPath, k: number, direction: 1 | -1): number {
  const a = path.points[k]
  const b = path.points[k + 1]
  return vectorAngle(b.x - a.x, b.y - a.y, direction)
}

/** First segment with length, searching from `start` in steps of `step`. */
function findSegment(path: PreparedPath, start: number, step: 1 | -1): number {
  const count = path.points.length - 1
  for (let k = start; k >= 0 && k < count; k += step) {
    if (segmentLength(path, k) > 0) return k
  }
  return -1
}

/**
 * Angle (radians) for facing along the path at fraction f.
 * direction 1 looks ahead (f + 1%), -1 looks back (f - 1%) for a backward leg.
 * Past either end it uses the angle of the last (or first) segment.
 */
export function angleAt(path: PreparedPath, f: number, direction: 1 | -1 = 1): number {
  if (isDegenerate(path)) return 0
  const ff = clamp01(f)
  const ahead = ff + direction * LOOKAHEAD
  const count = path.points.length - 1
  if (ahead > 1) {
    const k = findSegment(path, count - 1, -1)
    return k >= 0 ? segmentAngle(path, k, direction) : 0
  }
  if (ahead < 0) {
    const k = findSegment(path, 0, 1)
    return k >= 0 ? segmentAngle(path, k, direction) : 0
  }
  const a = pointAt(path, ff)
  const b = pointAt(path, ahead)
  const dx = b.x - a.x
  const dy = b.y - a.y
  if (Math.hypot(dx, dy) > 1e-9) return vectorAngle(dx, dy, 1) // b already lies in the travel direction
  // Flat spot (repeated points): use the nearest segment that has length.
  const here = segmentIndexAt(path, ff * path.total)
  const forward = findSegment(path, here, direction === 1 ? 1 : -1)
  const k = forward >= 0 ? forward : findSegment(path, here, direction === 1 ? -1 : 1)
  return k >= 0 ? segmentAngle(path, k, direction) : 0
}
