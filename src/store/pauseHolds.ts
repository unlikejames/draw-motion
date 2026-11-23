import type { PauseOverride, PausePoint } from '../engine'

/** The longest hold the Pause point card allows, in seconds. */
export const MAX_HOLD_SECONDS = 10
/** The stepper moves in half seconds. */
export const HOLD_STEP = 0.5

function hasOverride(pause: PausePoint, objectId: string): boolean {
  return pause.overrides !== undefined && Object.prototype.hasOwnProperty.call(pause.overrides, objectId)
}

/**
 * How long this object holds at the pause point, in seconds. 0 means it passes through.
 * Same rule as the engine: no override means the point's own seconds.
 */
export function holdFor(pause: PausePoint, objectId: string): number {
  const override = hasOverride(pause, objectId) ? pause.overrides?.[objectId] : undefined
  if (!override) return pause.seconds
  if (!override.stops) return 0
  return override.seconds ?? pause.seconds
}

/** Clamps to 0-10 and rounds to half seconds. */
export function roundHold(seconds: number): number {
  return Math.round(Math.min(MAX_HOLD_SECONDS, Math.max(0, seconds)) / HOLD_STEP) * HOLD_STEP
}

function withOverride(pause: PausePoint, objectId: string, override: PauseOverride | null): PausePoint {
  const rest: Record<string, PauseOverride> = {}
  for (const [id, o] of Object.entries(pause.overrides ?? {})) if (id !== objectId) rest[id] = o
  if (override) rest[objectId] = override
  const { overrides: _old, ...bare } = pause
  void _old
  return Object.keys(rest).length > 0 ? { ...bare, overrides: rest } : bare
}

/**
 * Sets one object's hold. 0 makes it pass, the point's own seconds removes the override,
 * anything else is that object's own hold. Returns the same pause when nothing changes.
 */
export function setHold(pause: PausePoint, objectId: string, seconds: number): PausePoint {
  if (!Number.isFinite(seconds)) return pause
  const hold = roundHold(seconds)
  if (holdFor(pause, objectId) === hold && (hold === pause.seconds ? !hasOverride(pause, objectId) : hasOverride(pause, objectId))) {
    return pause
  }
  if (hold === pause.seconds) return withOverride(pause, objectId, null)
  if (hold === 0) return withOverride(pause, objectId, { stops: false })
  return withOverride(pause, objectId, { stops: true, seconds: hold })
}
