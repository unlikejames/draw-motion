/** The shared pill's spacing (James, 28 Nov; Haz / Ariakit optical spacing), the same sums as `.dm-pill` in
 * editor.css. The browser works these out from `1lh`, `1em` and `1cap`; this mirrors them so a test can check them. */
export interface PillInput {
  /** pill height in px */
  readonly h: number
  /** font size in px (the side padding is 1em) */
  readonly fontSize: number
  /** line height in px (1lh) */
  readonly lineHeight: number
  /** cap height in px (1cap); Inter's is 0.727 of the font size */
  readonly capHeight?: number
  /** icon size in px */
  readonly icon?: number
}

export interface PillSpacing {
  readonly py: number
  readonly px: number
  readonly radius: number
  readonly gap: number
  /** padding on the side that ends with an icon */
  readonly iconSide: number
  /** padding on the side that ends with a label */
  readonly labelSide: number
}

export const INTER_CAP = 0.727

export function pillSpacing({ h, fontSize, lineHeight, capHeight = fontSize * INTER_CAP, icon = 16 }: PillInput): PillSpacing {
  const py = (h - lineHeight) / 2
  const px = fontSize
  const pill = py + lineHeight / 2
  const r = pill
  const gap = Math.max(py, px - (lineHeight - capHeight) / 2)
  const iconSide = px + ((h - icon) / 2 - px)
  const labelSide = px + r * (1 - Math.PI / 4) * (r / pill)
  return { py, px, radius: r, gap, iconSide, labelSide }
}
