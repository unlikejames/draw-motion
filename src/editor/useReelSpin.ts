import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

/** The webs turn once every 2 seconds at full speed (James, 2026-11-25; was 6 s). */
export const SPIN_DEG_PER_SEC = 180
/** How fast the speed eases: about 0.2 s, so the webs coast to a stop in roughly 1 s and ease back up the same way. */
export const SPIN_EASE_MS = 200
/** Below this share of full speed the webs count as stopped. */
export const SPIN_STOP_BELOW = 0.01

export interface SpinState {
  /** Degrees, kept below 360. */
  angle: number
  /** 0 = still, 1 = full speed. */
  speed: number
}

/**
 * One step of the spin. The speed eases toward `target` (1 while playing, 0 while paused) and the angle follows the speed.
 * Pure: the same input always gives the same output, whatever the frame rate.
 */
export function stepSpin(state: SpinState, target: 0 | 1, dtMs: number, easeMs = SPIN_EASE_MS): SpinState {
  const dt = Number.isFinite(dtMs) ? Math.min(Math.max(dtMs, 0), 250) : 0
  const blend = 1 - Math.exp(-dt / easeMs)
  let speed = state.speed + (target - state.speed) * blend
  if (target === 0 && speed < SPIN_STOP_BELOW) speed = 0
  if (target === 1 && speed > 1 - SPIN_STOP_BELOW) speed = 1
  // the angle moves by the average of the old and new speed over the step
  const angle = (state.angle + (SPIN_DEG_PER_SEC * ((state.speed + speed) / 2) * dt) / 1000) % 360
  return { angle, speed }
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Turns the given elements while `playing`. Pausing eases the speed down to a stop; playing eases it back up.
 * With reduced motion switched on in the system, nothing turns at all. Writes the transform directly (no re-render per frame).
 */
export function useReelSpin(playing: boolean, targets: RefObject<HTMLElement | null>[]): void {
  const state = useRef<SpinState>({ angle: 0, speed: 0 })
  useEffect(() => {
    if (prefersReducedMotion()) return
    let frame = 0
    let last = performance.now()
    const apply = () => {
      for (const t of targets) if (t.current) t.current.style.transform = `rotate(${state.current.angle}deg)`
    }
    const tick = (now: number) => {
      state.current = stepSpin(state.current, playing ? 1 : 0, now - last)
      last = now
      apply()
      // keep going while playing, or while the webs are still coasting to a stop
      if (playing || state.current.speed > 0) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing])
}
