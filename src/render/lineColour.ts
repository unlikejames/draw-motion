import type { Fill } from './fill'

/** The path line's purple (design.md: indigo #6366F1). */
export const PATH_LINE_COLOR = '#6366F1'
/** The path line on a background too close to its purple (James, 2026-11-27). */
export const PATH_LINE_ON_PURPLE = '#FFFFFF'
/**
 * How far apart (CIE76 colour difference in Lab) the background must be from the purple for the purple line to show well.
 * 2.3 is the smallest difference people notice; a thin dashed line needs much more, so closer than 25 gets the white line.
 */
export const LINE_MIN_DIFFERENCE = 25

/** "#RRGGBB" or "#RGB" as 0-255 channels, or null. */
function channels(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex.trim())
  if (!m) return null
  const d = m[1] as string
  const six = d.length === 3 ? [...d].map((c) => c + c).join('') : d
  return [0, 2, 4].map((i) => parseInt(six.slice(i, i + 2), 16)) as [number, number, number]
}

/** sRGB to CIE Lab (D65). */
function lab([r8, g8, b8]: [number, number, number]): [number, number, number] {
  const lin = (c8: number) => {
    const c = c8 / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const [r, g, b] = [lin(r8), lin(g8), lin(b8)]
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27) * t / 116 + 16 / 116)
  const [fx, fy, fz] = [f(x), f(y), f(z)]
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

/** How different two colours look (CIE76: distance in Lab). Infinity when one cannot be read. */
export function colourDifference(a: string, b: string): number {
  const ca = channels(a)
  const cb = channels(b)
  if (!ca || !cb) return Infinity
  const [l1, a1, b1] = lab(ca)
  const [l2, a2, b2] = lab(cb)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}

/**
 * The colour of the dashed path line on this scene background (James, 2026-11-27): white when the background is the
 * purple or close to it, the purple everywhere else. A gradient counts when either of its colours is that close.
 */
export function pathLineColour(background: Fill): string {
  const colours = typeof background === 'string' ? [background] : [background.from, background.to]
  return colours.some((c) => colourDifference(c, PATH_LINE_COLOR) < LINE_MIN_DIFFERENCE) ? PATH_LINE_ON_PURPLE : PATH_LINE_COLOR
}
