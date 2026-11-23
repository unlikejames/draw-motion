import type { MotionSettings, Path, PausePoint } from './types'

/** A pause after clamping, sorting and merging. `at` is 0-1, `ms` is the hold time. */
export interface Stop {
  at: number
  ms: number
}

/** Clamp to lo..hi. NaN becomes lo. */
function clamp(v: number, lo: number, hi: number): number {
  if (!(v >= lo)) return lo
  if (v > hi) return hi
  return v
}

/** Speed and spacing to 0-100, smoothness to 0-1. */
export function clampSettings(m: MotionSettings): MotionSettings {
  return {
    ...m,
    speed: clamp(m.speed, 0, 100),
    spacing: clamp(m.spacing, 0, 100),
    smoothness: clamp(m.smoothness, 0, 1),
  }
}

/**
 * Clamps `at` to 0-1 and `seconds` to 0 or more, sorts by `at`, adds up the seconds
 * of pauses that share one `at`, and drops pauses that last 0 ms.
 */
export function normalizePauses(pauses: readonly PausePoint[]): Stop[] {
  const cleaned = pauses.map((p) => ({
    at: clamp(p.at, 0, 1),
    ms: Number.isFinite(p.seconds) && p.seconds > 0 ? p.seconds * 1000 : 0,
  }))
  cleaned.sort((a, b) => a.at - b.at)
  const merged: Stop[] = []
  for (const s of cleaned) {
    const last = merged[merged.length - 1]
    if (last && last.at === s.at) last.ms += s.ms
    else merged.push({ ...s })
  }
  return merged.filter((s) => s.ms > 0)
}

/** Trip time without pauses, in ms: 10000 - speed x 98. Speed 0 = 10 s, speed 100 = 0.2 s. */
export function movingTimeMs(speed: number): number {
  return 10000 - clamp(speed, 0, 100) * 98
}

/** One trip, in ms: moving time plus every pause. */
export function lapLengthMs(path: Path): number {
  const moving = movingTimeMs(path.motion.speed)
  return normalizePauses(path.pauses).reduce((sum, s) => sum + s.ms, moving)
}

/** Time before the motion repeats: two laps for ping-pong (loop + reverse), otherwise one. */
export function cycleLengthMs(path: Path): number {
  const m = clampSettings(path.motion)
  const lap = lapLengthMs(path)
  return m.loop && m.reverse ? lap * 2 : lap
}
