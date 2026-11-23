import { angleAt, pointAt } from './path'
import type { PreparedPath } from './path'
import { timelineAt } from './timeline'
import type { Path, Pose } from './types'

/**
 * Position and angle of object `i` at scene time `t` (ms), before smoothing.
 * `prepared` is `preparePath(path.points)`, built once and reused.
 * The angle follows the leg's travel direction, so a short Bounce rebound does not flip it.
 */
export function rawPose(path: Path, prepared: PreparedPath, i: number, t: number, objectId?: string): Pose {
  const { f, backward } = timelineAt(path, i, t, objectId)
  const { x, y } = pointAt(prepared, f)
  const angle = path.motion.faceDirection ? angleAt(prepared, f, backward ? -1 : 1) : 0
  return { x, y, angle }
}
