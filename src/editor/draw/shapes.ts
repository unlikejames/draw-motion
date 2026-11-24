import type { Anchor, Point } from '../../engine'
import { fitCurve } from './fitCurve'

export type ShapeKind = 'square' | 'circle' | 'star' | 'spiral'

/** A shape is 40% of the shorter side of the scene. */
export const SHAPE_SHARE = 0.4
/** Handle length for a circle drawn with four points, as a share of the radius. */
export const CIRCLE_K = 0.5523
export const STAR_INNER = 0.4
export const SPIRAL_TURNS = 2.5
/** The spiral's inner end, as a share of its radius. */
export const SPIRAL_INNER = 0.1

export interface ShapeCurve {
  anchors: Anchor[]
  closed: boolean
}

const corner = (x: number, y: number): Anchor => ({ p: { x, y }, smooth: false })

/**
 * The shape as a curve, centred at `c` with width and height `size`. Each one starts where objects should start
 * (square: top-left; circle and star: top; spiral: its open outer end) and goes clockwise on screen.
 */
export function shapeCurve(kind: ShapeKind, c: Point, size: number): ShapeCurve {
  const r = size / 2
  if (kind === 'square') {
    return { anchors: [corner(c.x - r, c.y - r), corner(c.x + r, c.y - r), corner(c.x + r, c.y + r), corner(c.x - r, c.y + r)], closed: true }
  }
  if (kind === 'circle') {
    const k = CIRCLE_K * r
    return {
      anchors: [
        { p: { x: c.x, y: c.y - r }, in: { x: -k, y: 0 }, out: { x: k, y: 0 }, smooth: true },
        { p: { x: c.x + r, y: c.y }, in: { x: 0, y: -k }, out: { x: 0, y: k }, smooth: true },
        { p: { x: c.x, y: c.y + r }, in: { x: k, y: 0 }, out: { x: -k, y: 0 }, smooth: true },
        { p: { x: c.x - r, y: c.y }, in: { x: 0, y: k }, out: { x: 0, y: -k }, smooth: true },
      ],
      closed: true,
    }
  }
  if (kind === 'star') {
    const anchors = Array.from({ length: 10 }, (_, k) => {
      const angle = -Math.PI / 2 + (k * Math.PI) / 5
      const rr = k % 2 === 0 ? r : r * STAR_INNER
      return corner(c.x + Math.cos(angle) * rr, c.y + Math.sin(angle) * rr)
    })
    return { anchors, closed: true }
  }
  // spiral: from the outer end at the top, clockwise and inward
  const total = SPIRAL_TURNS * 2 * Math.PI
  const samples: Point[] = []
  for (let deg = 0; deg <= SPIRAL_TURNS * 360; deg += 5) {
    const theta = (deg * Math.PI) / 180
    const rr = r * (1 - (1 - SPIRAL_INNER) * (theta / total))
    const angle = -Math.PI / 2 + theta
    samples.push({ x: c.x + Math.cos(angle) * rr, y: c.y + Math.sin(angle) * rr })
  }
  return { anchors: fitCurve(samples, Math.max(0.25, size / 800)), closed: false }
}

/** The shape for a scene: in the middle, 40% of the shorter side. */
export function shapeForScene(kind: ShapeKind, scene: { width: number; height: number }): ShapeCurve {
  const size = SHAPE_SHARE * Math.min(scene.width, scene.height)
  return shapeCurve(kind, { x: scene.width / 2, y: scene.height / 2 }, size)
}
