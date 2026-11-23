export interface Point {
  x: number
  y: number
}

/** What one object does at a pause point, when it differs from the default. */
export interface PauseOverride {
  /** False: this object passes the point without holding. */
  stops: boolean
  /** When `stops` is true: this object's own hold in seconds. Default: the point's `seconds`. */
  seconds?: number
}

/** A stop on a path. `at` is a fraction 0-1 along the path. */
export interface PausePoint {
  at: number
  /** The hold for every object on the path, unless it has an override. */
  seconds: number
  /** Optional, keyed by object id. An object with no entry stops for `seconds`. */
  overrides?: Record<string, PauseOverride>
}

export type Feel = 'glide' | 'bounce' | 'zip' | 'steady'

export interface MotionSettings {
  /** 0-100 */
  speed: number
  /** 0-100 */
  spacing: number
  loop: boolean
  reverse: boolean
  faceDirection: boolean
  /** 0-1 */
  smoothness: number
}

/** Treat a Path as immutable: replace it (or its fields) instead of editing in place. */
export interface Path {
  id: string
  /** Already flattened points. */
  points: Point[]
  pauses: PausePoint[]
  feel: Feel
  motion: MotionSettings
  /**
   * Editor only: false hides this path's line and pause markers on the canvas while editing. Absent means shown.
   * The engine ignores it, and an exported video never shows a path line anyway.
   */
  showLine?: boolean
}

/** Angle in radians. */
export interface Pose {
  x: number
  y: number
  angle: number
}
