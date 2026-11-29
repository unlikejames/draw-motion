/** Colour maths for the Custom colour picker (R7b). Pure functions. */

const clamp01 = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0)

export interface Hsv {
  /** 0 to 360 */
  h: number
  /** 0 to 1 */
  s: number
  /** 0 to 1 */
  v: number
}

/** "#F97316" from 3 or 6 hex digits, with or without "#"; "#F9731680" when 8 digits give a see-through colour; null for anything else (R7b.4). */
export function parseHex(raw: string): string | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(raw.trim())
  if (!m) return null
  const d = m[1] as string
  const full = d.length === 3 ? [...d].map((c) => c + c).join('') : d
  const six = full.toUpperCase()
  return `#${six.length === 8 && six.endsWith('FF') ? six.slice(0, 6) : six}`
}

/** A colour split into "#RRGGBB" and its opacity, 0 (clear) to 1. Null when unreadable. */
export function splitColour(raw: string): { hex: string; alpha: number } | null {
  const c = parseHex(raw)
  if (!c) return null
  return { hex: c.slice(0, 7), alpha: c.length === 9 ? parseInt(c.slice(7, 9), 16) / 255 : 1 }
}

/** "#RRGGBB" with an opacity: plain when fully solid, else "#RRGGBBAA". */
export function joinColour(hex: string, alpha: number): string {
  const base = (parseHex(hex) ?? '#000000').slice(0, 7)
  const a = Math.round(clamp01(alpha) * 255)
  return a >= 255 ? base : `${base}${a.toString(16).padStart(2, '0').toUpperCase()}`
}

/** A colour as hue, saturation and brightness. Unreadable input is black. */
export function hexToHsv(hex: string): Hsv {
  const six = parseHex(hex) ?? '#000000'
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(six.slice(i, i + 2), 16) / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h, s: max === 0 ? 0 : d / max, v: max }
}

/** Hue, saturation and brightness as "#RRGGBB". */
export function hsvToHex({ h, s, v }: Hsv): string {
  const hue = ((Number.isFinite(h) ? h : 0) % 360 + 360) % 360
  const sat = clamp01(s)
  const val = clamp01(v)
  const c = val * sat
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = val - c
  const [r, g, b] =
    hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x]
  const to = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0').toUpperCase()
  return `#${to(r)}${to(g)}${to(b)}`
}

/** The recent colours after using `hex`: newest first, no repeats, at most 6. */
export function withRecent(list: readonly string[], hex: string, max = 6): string[] {
  const clean = parseHex(hex)
  if (!clean) return [...list]
  return [clean, ...list.filter((c) => c.toUpperCase() !== clean)].slice(0, max)
}

/** A colour's relative luminance (WCAG 2.x), 0 (black) to 1 (white). Unreadable input counts as white. */
export function luminance(hex: string): number {
  const clean = parseHex(hex)
  if (!clean) return 1
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(clean.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** The contrast ratio of two luminances (WCAG), 1 to 21. */
export const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

/**
 * The colour of the selection box on a scene background (James, 2026-11-27): white on a dark background, black on a light
 * one, whichever stands out more. A gradient counts by the average brightness of its two colours.
 */
export function selectionInk(background: string | { from: string; to: string }): 'black' | 'white' {
  const l = typeof background === 'string' ? luminance(background) : (luminance(background.from) + luminance(background.to)) / 2
  return contrast(1, l) > contrast(0, l) ? 'white' : 'black'
}
