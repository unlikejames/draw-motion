import type { Anchor, Point } from '../../engine'
import { fitCurve } from './fitCurve'

/** The preset paths (Figma 275:21416), in their order: Line, Arc, Circle, Spiral. Square and Star are gone (James, 2026-11-25). */
export type ShapeKind = 'line' | 'arc' | 'circle' | 'spiral'

/** The order of the preset buttons. */
export const PRESET_KINDS: readonly ShapeKind[] = ['line', 'arc', 'circle', 'spiral']

/** A shape is 40% of the shorter side of the scene. */
export const SHAPE_SHARE = 0.4
/** Handle length for a circle drawn with four points, as a share of the radius. */
export const CIRCLE_K = 0.5523
export const SPIRAL_TURNS = 2.5
/** The spiral's inner end, as a share of its radius. */
export const SPIRAL_INNER = 0.1
/**
 * The arc's hump, from the Figma "Arc icon" (281:612: M3 15.28 C6.58 6.50 18.58 6.55 21 15.28, 18 wide): the handles
 * reach 1/6 of the width in (the mean of 3.58 and 2.42) and 8.76/18 of it up, so the hump is 3/4 of that high.
 */
export const ARC_HANDLE_X = 3 / 18
export const ARC_HANDLE_Y = 8.76 / 18
export const ARC_HEIGHT = 0.75 * ARC_HANDLE_Y

export interface ShapeCurve {
  anchors: Anchor[]
  closed: boolean
}

const corner = (x: number, y: number): Anchor => ({ p: { x, y }, smooth: false })

/**
 * The shape as a curve, centred at `c` with width and height `size`. Each one starts where objects should start
 * (line and arc: the left end, going right; circle: the top, clockwise on screen; spiral: its open outer end, clockwise).
 */
export function shapeCurve(kind: ShapeKind, c: Point, size: number): ShapeCurve {
  const r = size / 2
  if (kind === 'line') {
    return { anchors: [corner(c.x - r, c.y), corner(c.x + r, c.y)], closed: false }
  }
  if (kind === 'arc') {
    const h = size * ARC_HEIGHT
    const hx = size * ARC_HANDLE_X
    const hy = size * ARC_HANDLE_Y
    return {
      anchors: [
        { p: { x: c.x - r, y: c.y + h / 2 }, out: { x: hx, y: -hy }, smooth: false },
        { p: { x: c.x + r, y: c.y + h / 2 }, in: { x: -hx, y: -hy }, smooth: false },
      ],
      closed: false,
    }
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
