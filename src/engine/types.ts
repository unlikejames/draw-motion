export interface Point {
  x: number
  y: number
}

/** A stop on a path. `at` is a fraction 0-1 along the path. */
export interface PausePoint {
  at: number
  seconds: number
}

export type Feel = 'glide' | 'bounce' | 'zip' | 'float'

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
}

/** Angle in radians. */
export interface Pose {
  x: number
  y: number
  angle: number
}
