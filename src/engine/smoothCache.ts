import type { PreparedPath } from './path'
import { rawPose } from './pose'
import { advanceSteps, finishPose, runStartMs, smoothAlpha, stepsBetween } from './smooth'
import { clampSettings } from './timeline'
import type { Path, Pose } from './types'

interface Entry {
  points: Path['points']
  pauses: Path['pauses']
  feel: Path['feel']
  motion: Path['motion']
  preparedPoints: PreparedPath['points']
  /** Start of the filter run this state belongs to. */
  t0: number
  /** Whole filter steps already run. */
  steps: number
  /** Filter state after `steps` steps. */
  state: Pose
}

/**
 * Remembers the filter state of each object, so playing or exporting forward only runs the
 * new steps for each frame. This keeps the cost in line with the number of frames.
 *
 * It returns exactly what the pure `smoothedPose` returns. The only stateful part of the engine.
 * It restarts on its own when time goes backwards, a new run starts, or the path changes.
 * Treat Path objects as immutable: replace fields instead of editing them in place.
 */
export class PoseCache {
  /** Counters for tests and tuning. */
  readonly stats = { stepsRun: 0, restarts: 0 }
  private readonly entries = new Map<string, Entry>()

  smoothedPose(path: Path, prepared: PreparedPath, i: number, t: number, objectId?: string): Pose {
    const now = Number.isFinite(t) && t > 0 ? t : 0
    const smoothness = clampSettings(path.motion).smoothness
    if (smoothness <= 0) return rawPose(path, prepared, i, now, objectId)

    const alpha = smoothAlpha(smoothness)
    const t0 = runStartMs(path, i, now, objectId)
    const target = stepsBetween(t0, now)
    const key = `${path.id}:${i}:${objectId ?? ''}`

    let entry = this.entries.get(key)
    const reusable =
      entry !== undefined &&
      entry.points === path.points &&
      entry.pauses === path.pauses &&
      entry.feel === path.feel &&
      entry.motion === path.motion &&
      entry.preparedPoints === prepared.points &&
      entry.t0 === t0 &&
      entry.steps <= target
    if (!entry || !reusable) {
      entry = {
        points: path.points,
        pauses: path.pauses,
        feel: path.feel,
        motion: path.motion,
        preparedPoints: prepared.points,
        t0,
        steps: 0,
        state: rawPose(path, prepared, i, t0, objectId),
      }
      this.entries.set(key, entry)
      this.stats.restarts++
    }

    const cur = advanceSteps(path, prepared, i, t0, entry.state, entry.steps, target, alpha, objectId)
    this.stats.stepsRun += target - entry.steps
    entry.state = cur
    entry.steps = target
    return finishPose(path, prepared, i, t0, cur, target, now, alpha, objectId)
  }

  clear(): void {
    this.entries.clear()
  }
}
