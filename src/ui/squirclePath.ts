import { getSvgPath } from 'figma-squircle'

/** Figma's corner smoothing on every rounded box in the "Apple look" page (James, 28 Nov). */
export const FIGMA_SMOOTHING = 0.6

/** One radius for all corners, or [top-left, top-right, bottom-right, bottom-left] like CSS. */
export type SquircleRadius = number | readonly [number, number, number, number]

/** A drop shadow like CSS box-shadow: offset, blur, spread, colour. */
export interface SquircleShadow {
  readonly x: number
  readonly y: number
  readonly blur: number
  readonly spread?: number
  readonly color: string
}

/** The Figma squircle outline of a w x h box, as an SVG path in its own pixels. Empty for an empty box. */
export function squirclePath(width: number, height: number, radius: SquircleRadius, smoothing = FIGMA_SMOOTHING): string {
  if (!(width > 0) || !(height > 0)) return ''
  const [tl, tr, br, bl] = typeof radius === 'number' ? [radius, radius, radius, radius] : radius
  // one line with single spaces, so it sits cleanly inside a CSS path('...')
  return getSvgPath({
    width,
    height,
    cornerSmoothing: smoothing,
    topLeftCornerRadius: tl,
    topRightCornerRadius: tr,
    bottomRightCornerRadius: br,
    bottomLeftCornerRadius: bl,
    preserveSmoothing: true,
  })
    .replace(/\s+/g, ' ')
    .trim()
}

/** CSS clip-path for that outline. */
export const clipPathOf = (d: string): string => (d ? `path('${d}')` : '')

/** How far a shadow can reach past the box, so the SVG filter region holds all of it. */
export function shadowReach(shadows: readonly SquircleShadow[]): number {
  return shadows.reduce((m, s) => Math.max(m, Math.abs(s.x) + Math.abs(s.y) + s.blur * 1.5 + Math.max(0, s.spread ?? 0)), 0) + 4
}

/** Moves an outline by dx, dy. figma-squircle writes M and L as absolute points and c and a as relative ones, so only
 * the M and L points move. */
export function movePath(d: string, dx: number, dy: number): string {
  return d.replace(/([ML])\s*(-?[\d.]+(?:e-?\d+)?)\s+(-?[\d.]+(?:e-?\d+)?)/g, (_, cmd: string, x: string, y: string) => `${cmd} ${round(Number(x) + dx)} ${round(Number(y) + dy)}`)
}

const round = (n: number) => Math.round(n * 10000) / 10000

/** A ring `spread` wide outside a w x h outline (like box-shadow 0 0 0 spread): the outer outline, then the box's own,
 * for an even-odd fill. Drawn in a box `spread` bigger on each side. */
export function ringPath(width: number, height: number, radius: number, spread: number, smoothing = FIGMA_SMOOTHING): string {
  const outer = squirclePath(width + spread * 2, height + spread * 2, radius + spread, smoothing)
  const inner = movePath(squirclePath(width, height, radius, smoothing), spread, spread)
  return `${outer} ${inner}`
}

/** Splits a CSS list on its top-level commas (not the ones inside rgb(...)). */
function splitTop(s: string): string[] {
  const parts: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) {
      parts.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) parts.push(cur.trim())
  return parts
}

/**
 * Reads a computed `box-shadow` (the browser writes it as "rgba(0, 0, 0, 0.5) 0px 20px 48px 0px, ..."): the outer shadows
 * become SVG shadows on the smoothed outline, the inset ones stay CSS (`inset`, ready to put back).
 */
export function parseBoxShadow(value: string): { outer: SquircleShadow[]; inset: string } {
  const outer: SquircleShadow[] = []
  const inset: string[] = []
  if (!value || value === 'none') return { outer, inset: '' }
  for (const part of splitTop(value)) {
    if (/\binset\b/.test(part)) {
      inset.push(part)
      continue
    }
    const color = /(rgba?\([^)]*\)|#[0-9a-f]{3,8}\b|transparent)/i.exec(part)?.[1] ?? 'rgb(0 0 0)'
    const nums = part
      .replace(color, ' ')
      .trim()
      .split(/\s+/)
      .map((n) => parseFloat(n))
      .filter((n) => Number.isFinite(n))
    const [x = 0, y = 0, blur = 0, spread = 0] = nums
    outer.push({ x, y, blur, spread, color })
  }
  return { outer, inset: inset.join(', ') }
}
