import { sceneLapMs } from '../../export/plan'
import type { Scene } from '../../render/scene'

// TEMPORARY: small clock helpers for the dev test page.

/** After a hidden tab or a slow frame, the clock moves on by at most this much. */
export const MAX_FRAME_JUMP_MS = 250

/** Moves the preview clock forward by one frame. Paused means it stays where it is. */
export function advanceTime(t: number, deltaMs: number, playing: boolean): number {
  if (!playing) return t
  const d = Number.isFinite(deltaMs) ? Math.min(Math.max(deltaMs, 0), MAX_FRAME_JUMP_MS) : 0
  return t + d
}

/** True when nothing loops and every object has reached the end of its path. */
export function isFinished(scene: Scene, t: number): boolean {
  return scene.paths.every((p) => !p.motion.loop) && t >= sceneLapMs(scene)
}

/** Pressing Play on a finished motion starts it again from the beginning. */
export function timeOnPlay(scene: Scene, t: number): number {
  return isFinished(scene, t) ? 0 : t
}

export function formatSeconds(ms: number): string {
  return `${(Math.max(0, ms) / 1000).toFixed(1)} s`
}
