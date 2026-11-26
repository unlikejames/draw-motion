/**
 * The shooting star's rules, as plain functions (Figma "Shooting star" 202:598 and the motion note 202:940):
 * comes in from the top edge of the screen and flies down and to the left (about 35 degrees), about 0.8 s, eases out; the tail fades in, then the whole star
 * fades out at the end. The first star shoots as soon as the editor opens, then the gaps alternate 7 s, 5 s, 7 s, 5 s.
 * The start point changes each time along the top edge, in the open gaps, and never crosses a panel, the top bar or the scene.
 * Off when the user prefers reduced motion. Nothing here touches the page, so it is easy to test.
 */

/** The star as exported from Figma: a 140 x 8 picture; the head is at x 130, y 4 (the right end), the tail runs to the left. */
export const STAR_WIDTH = 140
export const STAR_HEIGHT = 8
export const STAR_HEAD = { x: 130, y: 4 } as const

export const FLIGHT_MS = 800
/** Flies down and to the left: about 35 degrees below the horizontal. */
export const ANGLE_DEG = 35
/** How far the head travels in one flight, in pixels. */
export const TRAVEL_PX = 240
/** The sky is 280px high (Figma "Night sky (haunted)", 200:624). */
export const SKY_HEIGHT = 280
/** The first star is the first of the day: it shoots as soon as the editor opens. */
export const FIRST_DELAY_MS = 0
export const GAP_LONG_MS = 7000
export const GAP_SHORT_MS = 5000

const RAD = (ANGLE_DEG * Math.PI) / 180
/** Where the head ends up, from where it started (left and down). */
export const TRAVEL = { dx: -Math.cos(RAD) * TRAVEL_PX, dy: Math.sin(RAD) * TRAVEL_PX } as const
/** Where the tail's far end lies, from the head (right and up). */
const TAIL = { dx: Math.cos(RAD) * (STAR_HEAD.x), dy: -Math.sin(RAD) * (STAR_HEAD.x) } as const

/** The wait after star number `index` (0 is the first star) before the next one starts: 7 s, 5 s, 7 s, 5 s... */
export function gapAfterMs(index: number): number {
  return Math.max(0, Math.floor(index)) % 2 === 0 ? GAP_LONG_MS : GAP_SHORT_MS
}

/** When star number `index` starts, in ms after the editor opened: 0, 7000, 12000, 19000, 24000... (gaps run from one start to the next). */
export function starStartMs(index: number): number {
  let t = FIRST_DELAY_MS
  for (let k = 0; k < Math.max(0, Math.floor(index)); k++) t += gapAfterMs(k)
  return t
}

/**
 * The start screen's shower (James, 2026-11-26): a few stars at a time across the night sky, behind the banner and the cards.
 * Each of the SHOWER_COUNT stars runs its own loop: the first ones start a little apart, then each waits 1.8-4.2 s (picked at
 * random each time) from one start to its next, so they never fall in step.
 */
export const SHOWER_COUNT = 3
export const SHOWER_STAGGER_MS = 1100
export const SHOWER_GAP_MIN_MS = 1800
export const SHOWER_GAP_SPREAD_MS = 2400

/** When star number `star` of the shower first shoots: 0, 1.1 s, 2.2 s. */
export function showerFirstDelayMs(star: number): number {
  return Math.max(0, Math.floor(star)) * SHOWER_STAGGER_MS
}

/** The wait from one start of a shower star to its next: always longer than a flight, so one element never cuts itself off. */
export function showerGapMs(random: () => number): number {
  const r = random()
  const u = Number.isFinite(r) ? Math.min(1, Math.max(0, r)) : 0.5
  return Math.max(FLIGHT_MS + 200, Math.round(SHOWER_GAP_MIN_MS + u * SHOWER_GAP_SPREAD_MS))
}

/** Whether shooting stars run at all: not for a user who prefers reduced motion. (A hidden tab pauses them; see `remainingAfterPause`.) */
export function starsEnabled(prefersReducedMotion: boolean): boolean {
  return !prefersReducedMotion
}

/** After a pause (a hidden tab), how long is left of the wait that was running. */
export function remainingAfterPause(dueAtMs: number, pausedAtMs: number): number {
  return Math.max(0, dueAtMs - pausedAtMs)
}

const clamp01 = (t: number) => (Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0)
const smooth = (edge0: number, edge1: number, t: number) => {
  const x = clamp01((t - edge0) / (edge1 - edge0))
  return x * x * (3 - 2 * x)
}

export interface FlightFrame {
  /** 0 = at the start, 1 = at the end of the flight. Eases out: fast first, slow at the end. */
  progress: number
  /** 0 = only the head, 1 = the whole tail is showing. The tail fades in over the first third of the flight. */
  tail: number
  /** 1 while it flies, falling to 0 over the last third: the whole star fades out. */
  opacity: number
}

/** The star at moment `t` of its flight (0 to 1). */
export function flightFrame(t: number): FlightFrame {
  const x = clamp01(t)
  return { progress: 1 - Math.pow(1 - x, 3), tail: smooth(0, 0.35, x), opacity: 1 - smooth(0.7, 1, x) }
}

export type StarKeyframe = { transform: string; clipPath: string; opacity: number; offset: number }

/** The animation as keyframes (sampled from `flightFrame`), for the head starting at `start`. */
export function flightKeyframes(start: { x: number; y: number }, samples = 16): StarKeyframe[] {
  return Array.from({ length: samples + 1 }, (_, k) => {
    const offset = k / samples
    const f = flightFrame(offset)
    const hx = start.x + TRAVEL.dx * f.progress
    const hy = start.y + TRAVEL.dy * f.progress
    // flip the picture so its head leads to the left, then turn it to fly slightly downward; both about the head
    const transform = `translate(${round(hx - STAR_HEAD.x)}px, ${round(hy - STAR_HEAD.y)}px) rotate(${-ANGLE_DEG}deg) scale(-1, 1)`
    // the picture is drawn head on the right; reveal the tail from the head backwards
    const hidden = (1 - f.tail) * (STAR_HEAD.x / STAR_WIDTH) * 100
    return { transform, clipPath: `inset(0 0 0 ${round(hidden)}%)`, opacity: round(f.opacity * 1000) / 1000, offset }
  })
}

const round = (n: number) => Math.round(n * 100) / 100

export interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

/** Everything the star flies over, head and tail, from the start of the flight to its end, as one box. */
export function flightBox(start: { x: number; y: number }, pad = 0): Rect {
  const endX = start.x + TRAVEL.dx
  const endY = start.y + TRAVEL.dy
  return {
    left: Math.min(start.x, endX) - pad,
    right: Math.max(start.x, endX) + TAIL.dx + pad,
    top: Math.min(start.y, endY) + TAIL.dy - pad,
    bottom: Math.max(start.y, endY) + pad,
  }
}

/**
 * The ground the star really covers: small boxes along its body (head to tail end) at each step of the flight, so the empty
 * corner of the big box does not count. The star flies a diagonal, so the big box would block every start.
 */
export function flightTrack(start: { x: number; y: number }, pad = 0, steps = 24, bodyPoints = 8): Rect[] {
  const boxes: Rect[] = []
  for (let k = 0; k <= steps; k++) {
    const t = k / steps
    const hx = start.x + TRAVEL.dx * t
    const hy = start.y + TRAVEL.dy * t
    for (let j = 0; j <= bodyPoints; j++) {
      const u = j / bodyPoints
      const x = hx + TAIL.dx * u
      const y = hy + TAIL.dy * u
      boxes.push({ left: x - pad, right: x + pad, top: y - pad, bottom: y + pad })
    }
  }
  return boxes
}

export function rectsTouch(a: Rect, b: Rect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

/** How far apart the candidate start points are along the top edge, in pixels. */
const START_STEP = 4

/**
 * A start point on the top edge of the screen (y = 0, the tail comes in from above), with the whole flight in open sky: inside
 * the window sideways, inside the sky downward, and clear of every obstacle (panels, the top bar, the scene) by `margin`.
 * It checks places along the top edge every few pixels, keeps the open ones (the gaps), and picks one at random. Null when no place is open. `random` is any function giving numbers from 0 up to (not including) 1.
 */
export function pickStart(random: () => number, windowWidth: number, obstacles: readonly Rect[], margin = 8): { x: number; y: number } | null {
  const box0 = flightBox({ x: 0, y: 0 })
  const minX = -box0.left
  const maxX = windowWidth - box0.right
  if (!(maxX > minX) || box0.bottom > SKY_HEIGHT) return null
  const open: number[] = []
  for (let x = minX; x <= maxX; x += START_STEP) {
    const track = flightTrack({ x, y: 0 }, margin)
    if (!obstacles.some((o) => track.some((box) => rectsTouch(box, o)))) open.push(x)
  }
  if (open.length === 0) return null
  const x = open[Math.min(open.length - 1, Math.floor(random() * open.length))] as number
  return { x, y: 0 }
}
