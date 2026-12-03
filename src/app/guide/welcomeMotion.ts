/**
 * The welcome card's art in motion (James, 3 Dec): a true circular arc that the products ride, a full-width line the price
 * travels left to right, and a short line "New arrivals" rises up. Pure: where everything is at `ms`, so the card can draw
 * a frame and the tests can check the geometry. One loop of LOOP_MS that repeats until the card closes.
 */

/** The art's box. */
export const ART = { width: 520, height: 300 } as const
/** One loop. */
export const LOOP_MS = 7500
/** Products: five, a step apart; each step moves for MOVE_MS, then holds. */
export const STEP_MS = 1500
export const MOVE_MS = 600
export const PRODUCT_COUNT = 5
export const TILE = 120

/** Where the arc starts (off the bottom left; it ends mirrored at the bottom right) and how high its top is. */
export const ARC_END = { x: -50, y: 370 } as const
export const ARC_TOP = 130

/** The circle the arc lies on: through ARC_END and its mirror image, its top at (260, ARC_TOP). */
export const ARC = (() => {
  const left = ARC_END
  const top = ARC_TOP
  const half = ART.width / 2 - left.x
  const drop = left.y - top
  const r = (half * half + drop * drop) / (2 * drop)
  const cx = ART.width / 2
  const cy = top + r
  const from = Math.atan2(left.y - cy, left.x - cx)
  const to = Math.atan2(left.y - cy, ART.width - left.x - cx)
  return { cx, cy, r, from, to }
})()

/** The arc as SVG path data. */
export const ARC_PATH = `M${ARC_END.x} ${ARC_END.y}A${ARC.r} ${ARC.r} 0 0 1 ${ART.width - ARC_END.x} ${ARC_END.y}`
/** The price line's path: the whole width, left to right. */
export const PRICE_PATH = 'M-20 34H540'
/** The words' path: up from below the art to just under where they rest. */
export const RISE_PATH = 'M260 316V262'

/** A point on the arc at slot `s` (0 = its left end, PRODUCT_COUNT = its right end; 1 to 4 are on the card). */
export function arcPoint(s: number): { x: number; y: number; angle: number } {
  const a = ARC.from + ((ARC.to - ARC.from) * s) / PRODUCT_COUNT
  // the tile leans a little with the arc (less than the curve itself, so it reads as riding, not tipping)
  const lean = ((a + Math.PI / 2) * 180) / Math.PI
  return { x: ARC.cx + ARC.r * Math.cos(a), y: ARC.cy + ARC.r * Math.sin(a), angle: lean * 0.45 }
}

/** Apple's no-bounce ease (cubic-bezier(0.32, 0.72, 0, 1)), close enough for motion: fast out, long gentle settle. */
export function ease(x: number): number {
  const t = Math.min(1, Math.max(0, x))
  return 1 - Math.pow(1 - t, 3.2)
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

export interface WelcomeFrame {
  products: { x: number; y: number; angle: number; opacity: number }[]
  price: { x: number; opacity: number }
  rise: { y: number; opacity: number }
}

/**
 * Everything at `ms`. Products step one slot along the arc every STEP_MS. With reduced motion nothing travels: each slot
 * swaps to the next product with a quick dissolve, and the words fade in and out where they rest (Apple: replace motion with
 * a fade, don't just stop).
 */
export function welcomeFrame(ms: number, reduced = false): WelcomeFrame {
  const t = ((ms % LOOP_MS) + LOOP_MS) % LOOP_MS
  const step = Math.floor(t / STEP_MS)
  const into = t - step * STEP_MS
  const moved = reduced ? 0 : ease(into / MOVE_MS)
  // reduced: fade out over the first 180 ms, swap, fade back in over the next 180 ms
  const dip = reduced ? Math.min(1, Math.abs(into - 180) / 180) : 1
  const products = Array.from({ length: PRODUCT_COUNT }, (_, i) => {
    const slot = reduced ? (i + 1 + step + (into >= 180 ? 1 : 0)) % PRODUCT_COUNT : (i + 1 + step + moved) % PRODUCT_COUNT
    const p = arcPoint(slot)
    return { ...p, opacity: reduced ? (slot === 0 ? 0 : dip) : 1 }
  })
  // price: in from the left (0 to 0.9 s), holds, out to the right (4.5 to 5.4 s)
  const inP = ease(t / 900)
  const outP = ease((t - 4500) / 900)
  const price = reduced
    ? { x: 0, opacity: clamp01(t / 400) * (1 - clamp01((t - 4500) / 400)) }
    : { x: t < 4500 ? (inP - 1) * 400 : outP * 400, opacity: t < 4500 ? clamp01(t / 300) : 1 - clamp01((t - 4800) / 600) }
  // words: rise 1.0 to 1.8 s, hold, drop 5.8 to 6.6 s
  const up = ease((t - 1000) / 800)
  const down = ease((t - 5800) / 800)
  const shown = t < 5800 ? up : 1 - down
  const rise = reduced ? { y: 0, opacity: clamp01((t - 1000) / 400) * (1 - clamp01((t - 5800) / 400)) } : { y: (1 - shown) * 60, opacity: shown }
  return { products, price, rise }
}
