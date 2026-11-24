import type { Anchor, Point } from '../../engine'
import { flatten, handleOrUndefined } from './bezier'
import { dedupe } from './smoothFreehand'

/**
 * Fits smooth curves through a line of points (Philip Schneider, "An algorithm for automatically fitting digitized curves",
 * Graphics Gems, 1990): one cubic per stretch, split at the worst point until every point is close enough.
 */

type Cubic = [Point, Point, Point, Point]

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
const addP = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y })
const mul = (a: Point, s: number): Point => ({ x: a.x * s, y: a.y * s })
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y
const len = (a: Point) => Math.hypot(a.x, a.y)
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function unit(v: Point, fallback: Point): Point {
  const l = len(v)
  return l < 1e-12 ? fallback : { x: v.x / l, y: v.y / l }
}

function bez(c: Cubic, t: number): Point {
  const s = 1 - t
  const b0 = s * s * s
  const b1 = 3 * s * s * t
  const b2 = 3 * s * t * t
  const b3 = t * t * t
  return { x: b0 * c[0].x + b1 * c[1].x + b2 * c[2].x + b3 * c[3].x, y: b0 * c[0].y + b1 * c[1].y + b2 * c[2].y + b3 * c[3].y }
}

function bezD1(c: Cubic, t: number): Point {
  const s = 1 - t
  const a = mul(sub(c[1], c[0]), 3 * s * s)
  const b = mul(sub(c[2], c[1]), 6 * s * t)
  const d = mul(sub(c[3], c[2]), 3 * t * t)
  return addP(addP(a, b), d)
}

function bezD2(c: Cubic, t: number): Point {
  const s = 1 - t
  const a = mul(addP(sub(c[2], mul(c[1], 2)), c[0]), 6 * s)
  const b = mul(addP(sub(c[3], mul(c[2], 2)), c[1]), 6 * t)
  return addP(a, b)
}

function chordLengthParameters(pts: readonly Point[]): number[] {
  const u = [0]
  for (let k = 1; k < pts.length; k++) u.push(u[k - 1] + dist(pts[k], pts[k - 1]))
  const total = u[u.length - 1]
  return u.map((v) => (total === 0 ? 0 : v / total))
}

/** One cubic through the points with the given end directions (`t2` points back from the end into the line). */
function generateBezier(pts: readonly Point[], u: readonly number[], t1: Point, t2: Point): Cubic {
  const p0 = pts[0]
  const p3 = pts[pts.length - 1]
  let c00 = 0
  let c01 = 0
  let c11 = 0
  let x0 = 0
  let x1 = 0
  for (let k = 0; k < pts.length; k++) {
    const s = 1 - u[k]
    const b0 = s * s * s
    const b1 = 3 * u[k] * s * s
    const b2 = 3 * u[k] * u[k] * s
    const b3 = u[k] * u[k] * u[k]
    const a1 = mul(t1, b1)
    const a2 = mul(t2, b2)
    c00 += dot(a1, a1)
    c01 += dot(a1, a2)
    c11 += dot(a2, a2)
    const tmp = sub(pts[k], addP(mul(p0, b0 + b1), mul(p3, b2 + b3)))
    x0 += dot(a1, tmp)
    x1 += dot(a2, tmp)
  }
  const det = c00 * c11 - c01 * c01
  const alpha1 = Math.abs(det) < 1e-12 ? 0 : (x0 * c11 - x1 * c01) / det
  const alpha2 = Math.abs(det) < 1e-12 ? 0 : (c00 * x1 - c01 * x0) / det
  const segLen = dist(p0, p3)
  const eps = 1e-6 * segLen
  if (alpha1 < eps || alpha2 < eps) {
    const a = segLen / 3
    return [p0, addP(p0, mul(t1, a)), addP(p3, mul(t2, a)), p3]
  }
  return [p0, addP(p0, mul(t1, alpha1)), addP(p3, mul(t2, alpha2)), p3]
}

function reparameterize(c: Cubic, pts: readonly Point[], u: readonly number[]): number[] {
  return u.map((t, k) => {
    const d = sub(bez(c, t), pts[k])
    const d1 = bezD1(c, t)
    const d2 = bezD2(c, t)
    const num = dot(d, d1)
    const den = dot(d1, d1) + dot(d, d2)
    const next = Math.abs(den) < 1e-12 ? t : t - num / den
    return Math.min(1, Math.max(0, next))
  })
}

function maxError(c: Cubic, pts: readonly Point[], u: readonly number[]): { error: number; index: number } {
  let worst = 0
  let index = Math.floor(pts.length / 2)
  for (let k = 1; k < pts.length - 1; k++) {
    const d = sub(bez(c, u[k]), pts[k])
    const e = dot(d, d)
    if (e >= worst) {
      worst = e
      index = k
    }
  }
  return { error: worst, index }
}

/** The direction of the line through point `index` (from the points a little way before and after it, so wobble does not turn it). */
function centreTangent(pts: readonly Point[], index: number, radius: number): Point {
  let a = index - 1
  while (a > 0 && dist(pts[a], pts[index]) < radius) a--
  let b = index + 1
  while (b < pts.length - 1 && dist(pts[b], pts[index]) < radius) b++
  return unit(sub(pts[a], pts[b]), { x: 1, y: 0 })
}

function fitCubic(pts: readonly Point[], t1: Point, t2: Point, tolerance: number, iterations = 4): Cubic[] {
  const tol2 = tolerance * tolerance
  if (pts.length === 2) {
    const a = dist(pts[0], pts[1]) / 3
    return [[pts[0], addP(pts[0], mul(t1, a)), addP(pts[1], mul(t2, a)), pts[1]]]
  }
  let u = chordLengthParameters(pts)
  let curve = generateBezier(pts, u, t1, t2)
  let worst = maxError(curve, pts, u)
  if (worst.error < tol2) return [curve]
  if (worst.error < tol2 * 16) {
    for (let k = 0; k < iterations; k++) {
      u = reparameterize(curve, pts, u)
      curve = generateBezier(pts, u, t1, t2)
      worst = maxError(curve, pts, u)
      if (worst.error < tol2) return [curve]
    }
  }
  const split = Math.min(pts.length - 2, Math.max(1, worst.index))
  const centre = centreTangent(pts, split, Math.max(tolerance * 6, 1))
  return [
    ...fitCubic(pts.slice(0, split + 1), t1, centre, tolerance, iterations),
    ...fitCubic(pts.slice(split), mul(centre, -1), t2, tolerance, iterations),
  ]
}

/** Indexes of sharp turns in the line (angle above `degrees` over a window of `radius`). */
function findCorners(pts: readonly Point[], radius: number, degrees: number): number[] {
  const limit = Math.cos((degrees * Math.PI) / 180)
  const candidates: { index: number; turn: number }[] = []
  for (let k = 1; k < pts.length - 1; k++) {
    let a = k - 1
    while (a > 0 && dist(pts[a], pts[k]) < radius) a--
    let b = k + 1
    while (b < pts.length - 1 && dist(pts[b], pts[k]) < radius) b++
    const v1 = unit(sub(pts[k], pts[a]), { x: 1, y: 0 })
    const v2 = unit(sub(pts[b], pts[k]), { x: 1, y: 0 })
    const c = dot(v1, v2)
    if (c < limit) candidates.push({ index: k, turn: c })
  }
  const corners: number[] = []
  // keep only the sharpest in each group of nearby candidates
  let group: { index: number; turn: number }[] = []
  const flush = () => {
    if (group.length === 0) return
    corners.push(group.reduce((best, c) => (c.turn < best.turn ? c : best)).index)
    group = []
  }
  for (const c of candidates) {
    const last = group[group.length - 1]
    if (last && dist(pts[last.index], pts[c.index]) > radius) flush()
    group.push(c)
  }
  flush()
  return corners
}

/** The direction of the line leaving point `from` (looking a few points ahead, so wobble does not turn it). */
function leaving(pts: readonly Point[], radius: number): Point {
  let k = 1
  while (k < pts.length - 1 && dist(pts[0], pts[k]) < radius) k++
  return unit(sub(pts[k], pts[0]), { x: 1, y: 0 })
}

function curvesToAnchors(curves: readonly Cubic[], cornerAt: ReadonlySet<number>): Anchor[] {
  const anchors: Anchor[] = [{ p: curves[0][0], smooth: false }]
  curves.forEach((c, k) => {
    const out = handleOrUndefined(sub(c[1], c[0]))
    const first = anchors[anchors.length - 1]
    if (out) first.out = out
    const inn = handleOrUndefined(sub(c[2], c[3]))
    const anchor: Anchor = { p: c[3], smooth: k < curves.length - 1 && !cornerAt.has(k) }
    if (inn) anchor.in = inn
    anchors.push(anchor)
  })
  return anchors
}

/** The most points we try to fit in one go; a longer line is first thinned (it has far more points than a curve needs). */
const MAX_FIT_POINTS = 4000

/**
 * A smooth curve through the line: the fewest anchors (corner and smooth points with handles) that keep every point of the
 * line within `tolerance`. The first and last point are kept exactly; sharp turns become corner points.
 * Never returns more anchors than there are points.
 */
export function fitCurve(points: readonly Point[], tolerance: number, cornerDegrees = 50): Anchor[] {
  let pts = dedupe(points)
  if (pts.length === 0) return []
  if (pts.length === 1) return [{ p: pts[0], smooth: false }]
  if (pts.length > MAX_FIT_POINTS) {
    const step = Math.ceil(pts.length / MAX_FIT_POINTS)
    pts = pts.filter((_, k) => k % step === 0 || k === pts.length - 1)
  }
  const radius = Math.max(tolerance * 6, 1)
  const corners = findCorners(pts, radius, cornerDegrees)
  const cuts = [0, ...corners, pts.length - 1]
  const curves: Cubic[] = []
  const cornerCurveEnds = new Set<number>()
  for (let s = 0; s + 1 < cuts.length; s++) {
    const part = pts.slice(cuts[s], cuts[s + 1] + 1)
    const t1 = leaving(part, radius)
    const t2 = mul(leaving([...part].reverse(), radius), 1)
    const fitted = fitCubic(part, t1, t2, tolerance)
    curves.push(...fitted)
    if (s + 1 < cuts.length - 1) cornerCurveEnds.add(curves.length - 1)
  }
  return curvesToAnchors(curves, cornerCurveEnds)
}

/**
 * When `m` is exactly where a split (de Casteljau at t) of one cubic would put it, gives that cubic's handles back exactly.
 * Its handles split the pair in the ratio t : 1 - t, so t can be read from them. Null when `m` is not such a point.
 */
function undoSplit(a: Anchor, m: Anchor, b: Anchor): { out?: Point; in?: Point } | null {
  if (!m.in || !m.out) return null
  const li = len(m.in)
  const lo = len(m.out)
  const t = li / (li + lo)
  if (!(t > 1e-6 && t < 1 - 1e-6)) return null
  const zero = { x: 0, y: 0 }
  const out = mul(a.out ?? zero, 1 / t)
  const inn = mul(b.in ?? zero, 1 / (1 - t))
  const c: Cubic = [a.p, addP(a.p, out), addP(b.p, inn), b.p]
  const scale = Math.max(1, dist(a.p, b.p))
  const lerpP = (p: Point, q: Point, s: number) => addP(p, mul(sub(q, p), s))
  const ab = lerpP(c[0], c[1], t)
  const bc = lerpP(c[1], c[2], t)
  const cd = lerpP(c[2], c[3], t)
  const abc = lerpP(ab, bc, t)
  const bcd = lerpP(bc, cd, t)
  const mid = lerpP(abc, bcd, t)
  const close = (p: Point, q: Point) => dist(p, q) <= 1e-6 * scale
  if (!close(mid, m.p) || !close(addP(m.p, m.in), abc) || !close(addP(m.p, m.out), bcd)) return null
  const o = handleOrUndefined(out)
  const i = handleOrUndefined(inn)
  return { ...(o ? { out: o } : {}), ...(i ? { in: i } : {}) }
}

/**
 * Takes out the middle anchor `m` of `a`, `m`, `b` and returns the handles that `a` and `b` need so one curve keeps the old shape:
 * one cubic fitted through the old two segments with the outer handle directions. Two straight segments stay straight.
 */
export function mergeSegments(a: Anchor, m: Anchor, b: Anchor): { out?: Point; in?: Point } {
  const exact = undoSplit(a, m, b)
  if (exact) return exact
  const left = flatten([a, m], false, 0.02)
  const right = flatten([m, b], false, 0.02)
  const pts = dedupe([...left, ...right.slice(1)])
  if (!a.out && !m.in && !m.out && !b.in) return {}
  const chord = unit(sub(b.p, a.p), { x: 1, y: 0 })
  const t1 = a.out ? unit(a.out, chord) : chord
  const t2 = b.in ? unit(b.in, mul(chord, -1)) : mul(chord, -1)
  let u = chordLengthParameters(pts)
  let curve = generateBezier(pts, u, t1, t2)
  for (let k = 0; k < 24; k++) {
    u = reparameterize(curve, pts, u)
    curve = generateBezier(pts, u, t1, t2)
  }
  const out = handleOrUndefined(sub(curve[1], curve[0]))
  const inn = handleOrUndefined(sub(curve[2], curve[3]))
  return { ...(out ? { out } : {}), ...(inn ? { in: inn } : {}) }
}
