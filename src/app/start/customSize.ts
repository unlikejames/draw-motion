/**
 * The Custom size window's rules (Figma 321:6020, James 2026-11-26), as plain functions: the sides allowed, rounding to even
 * (an MP4 needs even sizes), the shape's ratio, the live preview box, keeping the ratio, and the last size used.
 */

export const CUSTOM_MIN = 200
export const CUSTOM_MAX = 3840

export interface Size {
  width: number
  height: number
}

/** A typed side, or null when it is not a whole number from 200 to 3,840. An odd number rounds up to even. */
export function parseSide(raw: string): number | null {
  const t = raw.trim().replace(/[\s,]/g, '')
  if (!/^\d{1,5}$/.test(t)) return null
  const n = Number(t)
  if (n < CUSTOM_MIN || n > CUSTOM_MAX) return null
  return n % 2 === 0 ? n : n + 1
}

/**
 * A typed side snapped into range (James, 27 Nov): a whole number below 200 becomes 200, above 3,840 becomes 3,840, and an
 * odd one rounds up to even. Null only when it is not a whole number at all (empty, letters), so nobody gets stuck.
 */
export function snapSide(raw: string): number | null {
  const t = raw.trim().replace(/[\s,]/g, '')
  if (!/^\d{1,9}$/.test(t)) return null
  const n = Math.min(CUSTOM_MAX, Math.max(CUSTOM_MIN, Number(t)))
  return n % 2 === 0 ? n : n + 1
}

/** "3,840" */
export function grouped(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** The help line under the boxes: the rule, then the real result (after rounding), when there is one. */
export function helpText(size: Size | null): string {
  const rule = `Between ${grouped(CUSTOM_MIN)} and ${grouped(CUSTOM_MAX)} px.`
  return size ? `${rule} Your video will be ${size.width} × ${size.height}.` : rule
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))

/** The shape's ratio in small numbers ("3:2", "16:9"); an awkward one as a decimal ("1.53:1"). */
export function ratioLabel(width: number, height: number): string {
  const g = gcd(Math.round(width), Math.round(height)) || 1
  const a = Math.round(width) / g
  const b = Math.round(height) / g
  if (a <= 32 && b <= 32) return `${a}:${b}`
  return width >= height ? `${(width / height).toFixed(2)}:1` : `1:${(height / width).toFixed(2)}`
}

/** "1200 × 800 · 3:2" */
export function previewLabel(size: Size): string {
  return `${size.width} × ${size.height} · ${ratioLabel(size.width, size.height)}`
}

/** The preview shape fitted in the preview's room (Figma 321:6283: 344 across, 110 high), never smaller than 4 px a side. */
export const PREVIEW_ROOM = { width: 344, height: 110 }
export function previewBox(size: Size): Size {
  const k = Math.min(PREVIEW_ROOM.width / size.width, PREVIEW_ROOM.height / size.height)
  return { width: Math.max(4, Math.round(size.width * k)), height: Math.max(4, Math.round(size.height * k)) }
}

/** With the ratio kept: the other side for a new side, `ratio` = width / height, held inside the limits. */
export function keepRatio(changed: 'width' | 'height', value: number, ratio: number): number {
  const other = changed === 'width' ? value / ratio : value * ratio
  return Math.min(CUSTOM_MAX, Math.max(CUSTOM_MIN, Math.round(other)))
}

const KEY = 'draw-motion:last-custom-size'

/** The last custom size used, or null. Kept in the browser only. */
export function loadLastCustom(store: Pick<Storage, 'getItem'> | null = browserStore()): Size | null {
  try {
    const raw = store?.getItem(KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<Size>
    const w = typeof v.width === 'number' ? parseSide(String(v.width)) : null
    const h = typeof v.height === 'number' ? parseSide(String(v.height)) : null
    return w && h ? { width: w, height: h } : null
  } catch {
    return null
  }
}

export function saveLastCustom(size: Size, store: Pick<Storage, 'setItem'> | null = browserStore()): void {
  try {
    store?.setItem(KEY, JSON.stringify(size))
  } catch {
    // private mode or full storage: the size is just not remembered
  }
}

function browserStore(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}
