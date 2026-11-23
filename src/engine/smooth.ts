import type { PreparedPath } from './path'
import { rawPose } from './pose'
import { clampSettings, lapState } from './timeline'
import type { Path, Pose } from './types'

/** The filter always runs in steps of 1/120 s, so the result never depends on the frame rate. */
export const STEP_MS = 1000 / 120

/**
 * Smoothness 1 would give alpha 0 (the object never moves), so the filter treats
 * 1 as this value instead. The slider still runs 0-1.
 */
export const MAX_SMOOTHNESS = 0.99

/** Share of the gap closed per step: alpha = 1 - smoothness^(step ms / 16). */
export function smoothAlpha(smoothness: number): number {
  const s = Math.min(MAX_SMOOTHNESS, Math.max(0, Number.isFinite(smoothness) ? smoothness : 0))
  return 1 - Math.pow(s, STEP_MS / 16)
}

/** Wraps an angle difference into (-PI, PI], so turns take the short way round. */
export function wrapAngle(a: number): number {
  let r = (a + Math.PI) % (2 * Math.PI)
  if (r <= 0) r += 2 * Math.PI
  return r - Math.PI
}

/** One filter step: move `alpha` of the way from `s` to `target`. */
export function stepPose(s: Pose, target: Pose, alpha: number): Pose {
  return {
    x: s.x + alpha * (target.x - s.x),
    y: s.y + alpha * (target.y - s.y),
    angle: s.angle + alpha * wrapAngle(target.angle - s.angle),
  }
}

/** Blend between two poses (r = 0 gives `a`, r = 1 gives `b`), angle the short way. */
export function blendPose(a: Pose, b: Pose, r: number): Pose {
  return {
    x: a.x + r * (b.x - a.x),
    y: a.y + r * (b.y - a.y),
    angle: a.angle + r * wrapAngle(b.angle - a.angle),
  }
}

/**
 * Where the filter run for this object starts: scene time 0, or in a plain loop
 * (loop on, reverse off) the moment the object jumped back to the path start.
 * Ping-pong has no jump, so it runs on from 0.
 */
export function runStartMs(path: Path, i: number, t: number, objectId?: string): number {
  const now = Number.isFinite(t) && t > 0 ? t : 0
  const m = clampSettings(path.motion)
  if (!m.loop || m.reverse) return 0
  const state = lapState(path, i, now, objectId)
  const head = state.tau - now
  return Math.min(now, Math.max(0, state.cycle * state.lapMs - head))
}

/** Runs filter steps `from + 1` to `to` on top of state `s`. */
export function advanceSteps(
  path: Path,
  prepared: PreparedPath,
  i: number,
  t0: number,
  s: Pose,
  from: number,
  to: number,
  alpha: number,
  objectId?: string,
): Pose {
  let cur = s
  for (let n = from + 1; n <= to; n++) {
    cur = stepPose(cur, rawPose(path, prepared, i, t0 + n * STEP_MS, objectId), alpha)
  }
  return cur
}

/** Number of whole filter steps between the run start and `t`. */
export function stepsBetween(t0: number, t: number): number {
  return Math.max(0, Math.floor((t - t0) / STEP_MS))
}

/** Blends the state after `steps` whole steps towards the next step, for the time left over. */
export function finishPose(
  path: Path,
  prepared: PreparedPath,
  i: number,
  t0: number,
  cur: Pose,
  steps: number,
  t: number,
  alpha: number,
  objectId?: string,
): Pose {
  const r = (t - t0 - steps * STEP_MS) / STEP_MS
  if (!(r > 0)) return cur
  const next = stepPose(cur, rawPose(path, prepared, i, t0 + (steps + 1) * STEP_MS, objectId), alpha)
  return blendPose(cur, next, Math.min(r, 1))
}

/**
 * Smoothed position and angle of object `i` at scene time `t` (ms). `objectId` picks that object's own pauses.
 * Runs the lag filter in fixed 1/120 s steps from the start of the run, so the value
 * for a given `t` is the same at any frame rate and in any call order.
 */
export function smoothedPose(path: Path, prepared: PreparedPath, i: number, t: number, objectId?: string): Pose {
  const now = Number.isFinite(t) && t > 0 ? t : 0
  const smoothness = clampSettings(path.motion).smoothness
  if (smoothness <= 0) return rawPose(path, prepared, i, now, objectId)
  const alpha = smoothAlpha(smoothness)
  const t0 = runStartMs(path, i, now, objectId)
  const steps = stepsBetween(t0, now)
  const start = rawPose(path, prepared, i, t0, objectId)
  const cur = advanceSteps(path, prepared, i, t0, start, 0, steps, alpha, objectId)
  return finishPose(path, prepared, i, t0, cur, steps, now, alpha, objectId)
}
