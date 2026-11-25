import type { Ctx2D } from './drawObject'

/** A gradient background: from `from` to `to` along `angle` degrees (CSS meaning: 135 runs from the top left to the bottom right). */
export interface LinearGradientFill {
  kind: 'linear'
  angle: number
  from: string
  to: string
}

/** A scene background: a colour such as "#FFFFFF", or a linear gradient. */
export type Fill = string | LinearGradientFill

/**
 * The seven gradients of the Scene card, read from Figma frame 01 ("Right Panel/Scene" 36:1576, "Color/Gradient"),
 * in Figma's order, all at 135 degrees.
 */
export const SCENE_GRADIENTS: readonly LinearGradientFill[] = [
  { kind: 'linear', angle: 135, from: '#FF5F6D', to: '#FFC371' },
  { kind: 'linear', angle: 135, from: '#FF6E7F', to: '#BFE9FF' },
  { kind: 'linear', angle: 135, from: '#3D7EAA', to: '#FFE47A' },
  { kind: 'linear', angle: 135, from: '#EECDA3', to: '#EF629F' },
  { kind: 'linear', angle: 135, from: '#FCC500', to: '#FB4B00' },
  { kind: 'linear', angle: 135, from: '#FF0092', to: '#6200E1' },
  { kind: 'linear', angle: 135, from: '#C04848', to: '#480048' },
]

/**
 * The line a CSS linear-gradient of `angle` degrees runs along in a `w` x `h` box: through the centre, long enough that
 * the corners get the first and last colour (the CSS rule), so the canvas matches the swatch in the card.
 */
export function gradientLine(angle: number, w: number, h: number): { x0: number; y0: number; x1: number; y1: number } {
  const a = (angle * Math.PI) / 180
  const dx = Math.sin(a)
  const dy = -Math.cos(a)
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2
  const cx = w / 2
  const cy = h / 2
  return { x0: cx - dx * half, y0: cy - dy * half, x1: cx + dx * half, y1: cy + dy * half }
}

/** Fills the scene rectangle with its background. A colour fills as before; a gradient fills with a canvas gradient. */
export function fillBackground(ctx: Ctx2D, fill: Fill, w: number, h: number): void {
  if (typeof fill === 'string') {
    ctx.fillStyle = fill
  } else {
    const { x0, y0, x1, y1 } = gradientLine(fill.angle, w, h)
    const g = ctx.createLinearGradient(x0, y0, x1, y1)
    // a fake canvas in tests returns nothing; then the first colour is used
    if (g) {
      g.addColorStop(0, fill.from)
      g.addColorStop(1, fill.to)
      ctx.fillStyle = g
    } else {
      ctx.fillStyle = fill.from
    }
  }
  ctx.fillRect(0, 0, w, h)
}

/** The CSS for a fill (for swatches and anything drawn by the page rather than the canvas). */
export function fillCss(fill: Fill): string {
  return typeof fill === 'string' ? fill : `linear-gradient(${fill.angle}deg, ${fill.from} 0%, ${fill.to} 100%)`
}

/** True when two fills are the same. */
export function sameFill(a: Fill, b: Fill): boolean {
  if (typeof a === 'string' || typeof b === 'string') return typeof a === typeof b && String(a).toLowerCase() === String(b).toLowerCase()
  return a.angle === b.angle && a.from.toLowerCase() === b.from.toLowerCase() && a.to.toLowerCase() === b.to.toLowerCase()
}
