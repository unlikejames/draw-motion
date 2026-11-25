import type { Anchor, Point } from '../../engine'
import type { ShapeCurve } from './shapes'

/**
 * A closed square curve for tests only (the Square preset is gone, James 2026-11-25): centred at `c`, `size` wide, starting
 * top-left and going clockwise on screen.
 */
export function squareCurve(c: Point, size: number): ShapeCurve {
  const r = size / 2
  const corner = (x: number, y: number): Anchor => ({ p: { x, y }, smooth: false })
  return { anchors: [corner(c.x - r, c.y - r), corner(c.x + r, c.y - r), corner(c.x + r, c.y + r), corner(c.x - r, c.y + r)], closed: true }
}
