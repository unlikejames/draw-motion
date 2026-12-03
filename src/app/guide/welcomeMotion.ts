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
  /** How much of the arc is drawn, 0 to 1 (it draws itself left to right as the card opens). */
  arc: number
}

/**
 * The entry (James, 3 Dec): the card's promise, acted out. The arc draws itself left to right (ARC_DRAW_MS), then the
 * products ride in along it from the left, the one with furthest to go leaving first, and settle into place one after
 * another. At INTRO_MS the loop takes over from exactly where they rest, so there is no seam.
 */
export const ARC_DRAW_MS = 650
export const INTRO_MS = 1750
const RIDE_MS = 1000
const RIDE_FIRST_MS = 280
const RIDE_GAP_MS = 110
/** The loop is joined part-way into its first step, while the products rest after a move. */
const JOIN_MS = MOVE_MS

/** Where product `i` rests when the loop takes over (slot 0 is off the card). */
const restSlot = (i: number) => (i + 2) % PRODUCT_COUNT

function loopFrame(t: number, reduced: boolean): WelcomeFrame['products'] {
  const tt = ((t % LOOP_MS) + LOOP_MS) % LOOP_MS
  const step = Math.floor(tt / STEP_MS)
  const into = tt - step * STEP_MS
  const moved = reduced ? 0 : ease(into / MOVE_MS)
  // reduced: fade out over the first 180 ms, swap, fade back in over the next 180 ms
  const dip = reduced ? Math.min(1, Math.abs(into - 180) / 180) : 1
  return Array.from({ length: PRODUCT_COUNT }, (_, i) => {
    const slot = reduced ? (i + 1 + step + (into >= 180 ? 1 : 0)) % PRODUCT_COUNT : (i + 1 + step + moved) % PRODUCT_COUNT
    const p = arcPoint(slot)
    return { ...p, opacity: reduced ? (slot === 0 ? 0 : dip) : 1 }
  })
}

function introProducts(e: number, reduced: boolean): WelcomeFrame['products'] {
  return Array.from({ length: PRODUCT_COUNT }, (_, i) => {
    const target = restSlot(i)
    const p = arcPoint(target)
    if (target === 0) return { ...p, opacity: 0 }
    // furthest first: slot 4 leaves at RIDE_FIRST_MS, slot 1 last
    const start = RIDE_FIRST_MS + (PRODUCT_COUNT - 1 - target) * RIDE_GAP_MS
    if (reduced) return { ...p, opacity: clamp01((e - start) / 300) }
    const k = ease((e - start) / RIDE_MS)
    return { ...arcPoint(target * k), opacity: e < start ? 0 : 1 }
  })
}

/**
 * Everything at `ms` after the card opens. First the entry, then one loop over and over: products step one slot along the
 * arc every STEP_MS; the price travels its line; "New arrivals" rises. With reduced motion nothing travels: the entry fades
 * in, each slot swaps to the next product with a quick dissolve, and the words fade in and out where they rest (Apple:
 * replace motion with a fade, don't just stop).
 */
export function welcomeFrame(ms: number, reduced = false): WelcomeFrame {
  const e = Math.max(0, ms)
  const arc = reduced ? clamp01(e / 300) : ease(e / ARC_DRAW_MS)
  const products = e < INTRO_MS ? introProducts(e, reduced) : loopFrame(e - INTRO_MS + JOIN_MS, reduced)
  const t = e - INTRO_MS
  if (t < 0) return { products, arc, price: { x: -400, opacity: 0 }, rise: { y: 60, opacity: 0 } }
  const lt = t % LOOP_MS
  // price: in from the left (0 to 0.9 s), holds, out to the right (4.5 to 5.4 s)
  const inP = ease(lt / 900)
  const outP = ease((lt - 4500) / 900)
  const price = reduced
    ? { x: 0, opacity: clamp01(lt / 400) * (1 - clamp01((lt - 4500) / 400)) }
    : { x: lt < 4500 ? (inP - 1) * 400 : outP * 400, opacity: lt < 4500 ? clamp01(lt / 300) : 1 - clamp01((lt - 4800) / 600) }
  // words: rise 1.0 to 1.8 s, hold, drop 5.8 to 6.6 s
  const up = ease((lt - 1000) / 800)
  const down = ease((lt - 5800) / 800)
  const shown = lt < 5800 ? up : 1 - down
  const rise = reduced ? { y: 0, opacity: clamp01((lt - 1000) / 400) * (1 - clamp01((lt - 5800) / 400)) } : { y: (1 - shown) * 60, opacity: shown }
  return { products, arc, price, rise }
}
