import { create } from 'zustand'
import type { Feel } from '../../engine'
import type { Fps } from '../../export/types'
import { DEV_DEFAULTS } from './devScene'
import type { DevSettings } from './devScene'

// TEMPORARY: state for the dev test page.

export const MAX_DEV_LOOPS = 10

export interface DevState extends DevSettings {
  playing: boolean
  fps: Fps
  /** Export length in whole laps. */
  loops: number
}

export interface DevActions {
  setFeel(feel: Feel): void
  setSpeed(speed: number): void
  setSpacing(spacing: number): void
  setSmoothness(smoothness: number): void
  setLoop(loop: boolean): void
  setReverse(reverse: boolean): void
  setFaceDirection(face: boolean): void
  setStarStops(stops: boolean): void
  setPlaying(playing: boolean): void
  setFps(fps: Fps): void
  setLoops(loops: number): void
  reset(): void
}

/** Clamp to lo..hi. NaN becomes lo. */
export function clampNumber(v: number, lo: number, hi: number): number {
  if (!(v >= lo)) return lo
  return v > hi ? hi : v
}

export const INITIAL_DEV_STATE: DevState = { ...DEV_DEFAULTS, playing: true, fps: 30, loops: 1 }

export const useDevStore = create<DevState & DevActions>()((set) => ({
  ...INITIAL_DEV_STATE,
  setFeel: (feel) => set({ feel }),
  setSpeed: (speed) => set({ speed: clampNumber(speed, 0, 100) }),
  setSpacing: (spacing) => set({ spacing: clampNumber(spacing, 0, 100) }),
  setSmoothness: (smoothness) => set({ smoothness: clampNumber(smoothness, 0, 1) }),
  setLoop: (loop) => set({ loop }),
  setReverse: (reverse) => set({ reverse }),
  setFaceDirection: (faceDirection) => set({ faceDirection }),
  setStarStops: (starStops) => set({ starStops }),
  setPlaying: (playing) => set({ playing }),
  setFps: (fps) => set({ fps }),
  setLoops: (loops) => set({ loops: Math.floor(clampNumber(loops, 1, MAX_DEV_LOOPS)) }),
  reset: () => set({ ...INITIAL_DEV_STATE }),
}))

/** Just the motion controls, for building the scene. */
export function pickSettings(s: DevSettings): DevSettings {
  return {
    feel: s.feel,
    speed: s.speed,
    spacing: s.spacing,
    loop: s.loop,
    reverse: s.reverse,
    faceDirection: s.faceDirection,
    smoothness: s.smoothness,
    starStops: s.starStops,
  }
}
