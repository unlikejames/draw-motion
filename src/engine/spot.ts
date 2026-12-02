/**
 * "On the spot" motion (James, 2026-12-02; Figma 510:9269): a small loop an object plays where it is, on its own or on top
 * of its ride along a path. Pure: the same moment always gives the same answer, so the preview and the export match.
 */

export type SpotKind = 'spin' | 'breathe' | 'bob' | 'sway' | 'shine'
export type SpotSpeed = 'slow' | 'normal' | 'fast'
export type SpotStrength = 'subtle' | 'normal' | 'strong'
export type SpotDirection = 'right' | 'left'

export interface SpotMotion {
  kind: SpotKind
  /** Absent: normal. */
  speed?: SpotSpeed
  /** Breathe, Bob and Sway only. Absent: subtle (the card's default, so a post never looks cheap). */
  strength?: SpotStrength
  /** Spin only: right is clockwise. Absent: right. */
  direction?: SpotDirection
}

export const SPOT_KINDS: readonly SpotKind[] = ['spin', 'breathe', 'bob', 'sway', 'shine']

/** The change on top of the object's pose: a nudge in scene pixels, an extra turn in radians and a size factor. */
export interface SpotState {
  dx: number
  dy: number
  angle: number
  scale: number
  /** Shine: where the light band is across the object, 0 (left edge) to 1 (right edge); absent between sweeps. */
  shine?: number
}

export const NO_SPOT: SpotState = { dx: 0, dy: 0, angle: 0, scale: 1 }

/** Seconds for one loop, by speed. A spin is slower than a breathe at the same speed. */
const PERIOD: Record<SpotKind, Record<SpotSpeed, number>> = {
  spin: { slow: 9, normal: 6, fast: 3 },
  breathe: { slow: 3, normal: 2, fast: 1.2 },
  bob: { slow: 3, normal: 2, fast: 1.2 },
  sway: { slow: 3, normal: 2, fast: 1.2 },
  // a sweep, then a rest: the light crosses in the first part of each loop
  shine: { slow: 4, normal: 3, fast: 2 },
}

/** Shine: the share of each loop the light takes to cross. */
const SHINE_SWEEP = 0.3

/** How big the loop is, by strength. Breathe: share of the size; Bob: share of the object's height; Sway: degrees. */
const AMOUNT: Record<Exclude<SpotKind, 'spin' | 'shine'>, Record<SpotStrength, number>> = {
  breathe: { subtle: 0.04, normal: 0.08, strong: 0.14 },
  bob: { subtle: 0.06, normal: 0.12, strong: 0.2 },
  sway: { subtle: 4, normal: 8, strong: 14 },
}

/**
 * The loop's length in seconds. Inside a scene of known length it is stretched a little so a whole number of loops fits, so
 * the last frame of a looping video joins its first frame with no jump.
 */
export function spotPeriod(spot: SpotMotion, sceneSeconds = Infinity): number {
  const base = PERIOD[spot.kind]?.[spot.speed ?? 'normal'] ?? 2
  if (!Number.isFinite(sceneSeconds) || sceneSeconds <= 0) return base
  const loops = Math.max(1, Math.round(sceneSeconds / base))
  return sceneSeconds / loops
}

/**
 * The on-the-spot change at `tMs` on the scene's clock. `height` is the object's height in scene pixels (Bob moves a share of
 * it). Never throws; no motion or a bad number gives no change.
 */
export function spotAt(spot: SpotMotion | undefined, tMs: number, sceneMs = Infinity, height = 0): SpotState {
  if (!spot || !SPOT_KINDS.includes(spot.kind)) return NO_SPOT
  const t = Number.isFinite(tMs) ? tMs / 1000 : 0
  const period = spotPeriod(spot, Number.isFinite(sceneMs) ? sceneMs / 1000 : Infinity)
  const phase = (t / period) % 1
  const wave = Math.sin(phase * Math.PI * 2)
  const strength = spot.strength ?? 'subtle'
  switch (spot.kind) {
    case 'spin': {
      const sign = spot.direction === 'left' ? -1 : 1
      return { ...NO_SPOT, angle: sign * phase * Math.PI * 2 }
    }
    case 'breathe':
      return { ...NO_SPOT, scale: 1 + AMOUNT.breathe[strength] * wave }
    case 'bob': {
      const h = Number.isFinite(height) && height > 0 ? height : 0
      return { ...NO_SPOT, dy: -AMOUNT.bob[strength] * h * wave }
    }
    case 'sway':
      return { ...NO_SPOT, angle: (AMOUNT.sway[strength] * Math.PI * wave) / 180 }
    case 'shine':
      return phase < SHINE_SWEEP ? { ...NO_SPOT, shine: phase / SHINE_SWEEP } : NO_SPOT
  }
}
