export type { Anchor, Feel, MotionSettings, Path, PauseOverride, PausePoint, PathSource, Point, Pose } from './types'
export { angleAt, LOOKAHEAD, pointAt, preparePath } from './path'
export type { PreparedPath } from './path'
export { ALL_FEELS, applyFeel } from './feels'
export {
  clampSettings,
  cycleLengthMs,
  fractionAtLapTime,
  headStartMs,
  lapLengthMs,
  lapState,
  movingTimeMs,
  normalizePauses,
  timelineAt,
} from './timeline'
export type { LapState, Stop, TimelinePoint } from './timeline'
export { rawPose } from './pose'
export { MAX_SMOOTHNESS, runStartMs, smoothAlpha, smoothedPose, STEP_MS } from './smooth'
export { PoseCache } from './smoothCache'
export { DEFAULT_REVEAL_SECONDS, REVEALS, appearanceAt, easeOut, easeOutBack, hasAppearance } from './appearance'
export type { Appearance, AppearanceState, Reveal, Wipe } from './appearance'
export { NO_SPOT, SPOT_KINDS, spotAt, spotPeriod } from './spot'
export type { SpotDirection, SpotKind, SpotMotion, SpotSpeed, SpotState, SpotStrength } from './spot'
