import { sceneLapMs } from '../../export/plan'
import { withoutHidden } from '../../render/scene'
import type { Scene } from '../../render/scene'

/**
 * The time readout above the active scene (Figma 317:9603, James 2026-11-26): "00:03 / 00:08". Plain functions.
 * The length is the scene's longest path (speed, feel and pauses all count, as in the export), hidden paths left out.
 */

/** The scene's full length in ms (one lap of its longest path). */
export function sceneLengthMs(scene: Scene, hiddenPathIds?: ReadonlySet<string>): number {
  return sceneLapMs(withoutHidden(scene, hiddenPathIds))
}

/** Where playback is within the scene: a looping scene starts again each lap; one that plays once stops at its end. */
export function readoutTime(scene: Scene, t: number, hiddenPathIds?: ReadonlySet<string>): number {
  const visible = withoutHidden(scene, hiddenPathIds)
  const lap = sceneLapMs(visible)
  const at = Number.isFinite(t) ? Math.max(0, t) : 0
  if (lap <= 0) return 0
  return visible.paths.some((p) => p.motion.loop) ? at % lap : Math.min(at, lap)
}

/** "00:03": minutes and seconds, to the nearest second. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.round((Number.isFinite(ms) ? ms : 0) / 1000))
  const mm = Math.floor(s / 60)
  const ss = s % 60
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
}
