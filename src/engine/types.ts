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
  /** Forward runs from the path's start to its end; backward from its end to its start. Absent means forward. */
  direction?: 'forward' | 'backward'
  /** 0-1 */
  smoothness: number
}

/**
 * A point on a curve you can drag, with the two handles that bend the curve through it (Spec 3).
 * Editor-only data: the engine never reads it, it only reads `Path.points`.
 */
export interface Anchor {
  p: Point
  /** Handle of the segment that arrives here, as an offset from `p`. Absent: no handle. */
  in?: Point
  /** Handle of the segment that leaves here, as an offset from `p`. Absent: no handle. */
  out?: Point
  /** True: the two handles stay in line (a smooth point). False: a corner point. */
  smooth: boolean
}

/** How a path was made, so the editor can edit it again. The engine ignores it. */
export type PathSource =
  /** Freehand lines (fitted on release) and shapes: `Path.points` is always the flattened curve. */
  { kind: 'curve'; anchors: Anchor[]; closed: boolean }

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
  /**
   * Editor only: how far the path has been turned with the Move box, in radians. The Move box is drawn at this angle.
   * Absent means 0. The engine ignores it: the points are already turned.
   */
  rotation?: number
  /**
   * Editor only (James, 2026-12-02): a path made for one object that stays on the spot. It is a single point, so the object
   * holds still there; its line is never drawn. Absent: a normal path.
   */
  spot?: boolean
  /** Editor only: the name the user gave it in the Paths list (double-click to rename). Absent means "Path <its place>". */
  name?: string
  /** Editor only: how the path was drawn and, for curves, its anchors. Absent means plain points. The engine ignores it. */
  source?: PathSource
}

/** Angle in radians. */
export interface Pose {
  x: number
  y: number
  angle: number
}
