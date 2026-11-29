/**
 * When an object is on screen and how it looks while it is (AI motion brain, docs/design/ai-motion-brain.md): a start and
 * an end time, an enter and an exit, and a scale and an opacity that change over its run. Pure maths; the renderer applies
 * the result, so the preview and the export draw the same frame.
 */

/** How an object arrives or leaves. */
export const REVEALS = ['none', 'fade', 'pop', 'wipe-left', 'wipe-up'] as const
export type Reveal = (typeof REVEALS)[number]

/** All times in seconds on the scene's clock. Every field is optional: an object with none is always there, as before. */
export interface Appearance {
  /** It is not drawn before this. Default 0. */
  startAt?: number
  /** It is gone from this moment on. Default: the end of the scene. */
  endAt?: number
  enter?: Reveal
  /** 0.15-0.8 s is the range the AI may use; any positive number works. Default 0.4. */
  enterDuration?: number
  exit?: Reveal
  exitDuration?: number
  /** Scale and opacity at the start and at the end of its time on screen (linear between). Default 1. */
  scaleFrom?: number
  scaleTo?: number
  opacityFrom?: number
  opacityTo?: number
}

/** The share of the object still showing in a wipe: 1 is all of it. */
export interface Wipe {
  /** Revealed from its left edge. 1 when not wiping that way. */
  left: number
  /** Revealed from its bottom edge upwards. 1 when not wiping that way. */
  up: number
}

export interface AppearanceState {
  visible: boolean
  /** 0-1 */
  opacity: number
  /** 0 or more */
  scale: number
  wipe: Wipe
}

export const DEFAULT_REVEAL_SECONDS = 0.4
/** The hidden state: nothing is drawn. */
export const HIDDEN: AppearanceState = { visible: false, opacity: 0, scale: 0, wipe: { left: 1, up: 1 } }

const clamp01 = (v: number): number => (v > 0 ? (v < 1 ? v : 1) : 0)
const num = (v: number | undefined, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const lerp = (a: number, b: number, r: number): number => a + (b - a) * r

/** Fast in, slow settle. */
export function easeOut(x: number): number {
  const r = 1 - clamp01(x)
  return 1 - r * r * r
}

/** A small overshoot on the way in (a pop that lands a touch big, then settles). 0 at 0, 1 at 1. */
export function easeOutBack(x: number): number {
  const c1 = 1.2
  const c3 = c1 + 1
  const r = clamp01(x) - 1
  return 1 + c3 * r * r * r + c1 * r * r
}

interface Edge {
  opacity: number
  scale: number
  left: number
  up: number
}

/** The look of one edge (the arrival or the departure) at progress p, 0 (not there) to 1 (all there). */
function edge(kind: Reveal | undefined, p: number): Edge {
  const e = clamp01(p)
  switch (kind) {
    case 'fade':
      return { opacity: easeOut(e), scale: 1, left: 1, up: 1 }
    case 'pop':
      return { opacity: clamp01(easeOut(e) * 2), scale: Math.max(0, easeOutBack(e)), left: 1, up: 1 }
    case 'wipe-left':
      return { opacity: 1, scale: 1, left: easeOut(e), up: 1 }
    case 'wipe-up':
      return { opacity: 1, scale: 1, left: 1, up: easeOut(e) }
    default:
      return { opacity: 1, scale: 1, left: 1, up: 1 }
  }
}

/**
 * The state of an object at `tMs` on the scene's clock. `sceneMs` is the end of the scene (used when there is no `endAt`).
 * Before `startAt` and from `endAt` on it is hidden. Never throws; a bad number is the same as an absent one.
 */
export function appearanceAt(a: Appearance | undefined, tMs: number, sceneMs = Infinity): AppearanceState {
  const t = Number.isFinite(tMs) ? tMs / 1000 : 0
  if (!a) return { visible: true, opacity: 1, scale: 1, wipe: { left: 1, up: 1 } }
  const start = Math.max(0, num(a.startAt, 0))
  const end = Math.max(start, num(a.endAt, Number.isFinite(sceneMs) ? sceneMs / 1000 : Infinity))
  if (t < start || t >= end) return HIDDEN
  const window = end - start
  const run = Number.isFinite(window) && window > 0 ? clamp01((t - start) / window) : 0
  const inSeconds = Math.max(1e-3, num(a.enterDuration, DEFAULT_REVEAL_SECONDS))
  const outSeconds = Math.max(1e-3, num(a.exitDuration, DEFAULT_REVEAL_SECONDS))
  const arriving = edge(a.enter, (t - start) / inSeconds)
  const leaving = edge(a.exit, (end - t) / outSeconds)
  return {
    visible: true,
    opacity: clamp01(lerp(clamp01(num(a.opacityFrom, 1)), clamp01(num(a.opacityTo, 1)), run) * arriving.opacity * leaving.opacity),
    scale: Math.max(0, lerp(num(a.scaleFrom, 1), num(a.scaleTo, 1), run) * arriving.scale * leaving.scale),
    wipe: { left: Math.min(arriving.left, leaving.left), up: Math.min(arriving.up, leaving.up) },
  }
}

/** True when the object has some timing or look (so a scene without them takes the old, faster path). */
export function hasAppearance(a: Appearance | undefined): boolean {
  return a !== undefined && Object.keys(a).length > 0
}
