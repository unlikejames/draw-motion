import { applyFeel } from './feels'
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

/** How far object `i` runs ahead of object 0, in ms: i x (spacing / 100) x moving time. */
export function headStartMs(path: Path, i: number): number {
  const m = clampSettings(path.motion)
  return Math.max(0, i) * (m.spacing / 100) * movingTimeMs(m.speed)
}

export interface LapState {
  /** Object clock: scene time plus head start, in ms. */
  tau: number
  /** Time on the one-lap timeline, 0 to lapMs. */
  u: number
  /** True while the object travels from the end towards the start. */
  backward: boolean
  /** Number of whole cycles finished (a cycle is a lap, or two laps for ping-pong). */
  cycle: number
  lapMs: number
}

/**
 * Turns scene time into a time on the one-lap timeline.
 * Applies the head start, then loop and reverse:
 *   loop off, reverse off: u = min(tau, L)         forward
 *   loop off, reverse on:  u = L - min(tau, L)     backward
 *   loop on,  reverse off: u = tau mod L           forward
 *   loop on,  reverse on:  ping-pong over 2L       forward then backward
 * Backward legs run the same timeline in reverse, so pauses keep their places.
 */
export function lapState(path: Path, i: number, t: number): LapState {
  const m = clampSettings(path.motion)
  const lapMs = lapLengthMs(path)
  const tau = (Number.isFinite(t) && t > 0 ? t : 0) + headStartMs(path, i)
  if (!m.loop) {
    const c = Math.min(tau, lapMs)
    return { tau, u: m.reverse ? lapMs - c : c, backward: m.reverse, cycle: 0, lapMs }
  }
  if (!m.reverse) {
    const cycle = Math.floor(tau / lapMs)
    return { tau, u: tau - cycle * lapMs, backward: false, cycle, lapMs }
  }
  const cycleMs = lapMs * 2
  const cycle = Math.floor(tau / cycleMs)
  const w = tau - cycle * cycleMs
  if (w < lapMs) return { tau, u: w, backward: false, cycle, lapMs }
  return { tau, u: cycleMs - w, backward: true, cycle, lapMs }
}

/**
 * Path fraction (0-1) at time `u` on the one-lap timeline.
 * Pauses split the trip into moving stretches (path start, each pause, path end).
 * A stretch from a(k) to a(k+1) lasts (a(k+1) - a(k)) x moving time. The feel runs
 * on each stretch on its own, never on a pause, so the object stops exactly at each `at`.
 */
export function fractionAtLapTime(path: Path, u: number): number {
  const m = clampSettings(path.motion)
  const moving = movingTimeMs(m.speed)
  const stops = normalizePauses(path.pauses)
  const now = u > 0 ? u : 0
  // Same sum as lapLengthMs, so the very end of the lap is exactly 1 (no rounding crumbs).
  const lap = stops.reduce((sum, s) => sum + s.ms, moving)
  if (now >= lap) return 1
  let time = 0
  let prev = 0
  for (const s of stops) {
    const d = (s.at - prev) * moving
    if (now < time + d) return prev + (s.at - prev) * applyFeel(path.feel, (now - time) / d)
    time += d
    if (now < time + s.ms) return s.at
    time += s.ms
    prev = s.at
  }
  const d = (1 - prev) * moving
  if (now < time + d) return prev + (1 - prev) * applyFeel(path.feel, (now - time) / d)
  return 1
}

export interface TimelinePoint {
  /** Path fraction 0-1. */
  f: number
  /** True while the object travels from the end towards the start. */
  backward: boolean
  state: LapState
}

/**
 * The timing function. For object `i` at scene time `t` (ms), in this order:
 * clamp settings, moving time, lap length, head start, loop and reverse,
 * pauses (hold or moving stretch), feel on the stretch.
 */
export function timelineAt(path: Path, i: number, t: number): TimelinePoint {
  const state = lapState(path, i, t)
  return { f: fractionAtLapTime(path, state.u), backward: state.backward, state }
}
