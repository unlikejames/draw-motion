import { preparePath, smoothedPose } from '../../engine'
import type { Point } from '../../engine'
import { objectsOnPath } from '../../render/scene'
import type { MotionObject, Scene } from '../../render/scene'

/** Half the width and height of an object as it is drawn (text is measured roughly: 0.6 of the font size per letter). */
export function halfSize(object: MotionObject): { hw: number; hh: number } {
  if (object.kind === 'image') return { hw: object.width / 2, hh: object.height / 2 }
  if (object.kind === 'shape') return { hw: object.size / 2, hh: (object.height ?? object.size) / 2 }
  return { hw: (object.text.length * object.fontSize * 0.6) / 2, hh: object.fontSize / 2 }
}

/**
 * The object under `p` (scene units) at moment `t` of the preview, the top-most first (the first path draws on top, and on a
 * path the later objects draw over the earlier ones). Hidden paths are skipped. The box is not turned with the object, which
 * is close enough for a click. Null when there is none.
 */
export function objectAt(scene: Scene, t: number, p: Point, hiddenPathIds: ReadonlySet<string>): { objectId: string; pathId: string } | null {
  for (const path of scene.paths) {
    if (hiddenPathIds.has(path.id) || path.points.length < 2) continue
    const prepared = preparePath(path.points)
    const objects = objectsOnPath(scene, path.id)
    for (let slot = objects.length - 1; slot >= 0; slot--) {
      const object = objects[slot]
      const pose = smoothedPose(path, prepared, slot, t, object.id)
      const { hw, hh } = halfSize(object)
      if (Math.abs(p.x - pose.x) <= hw && Math.abs(p.y - pose.y) <= hh) return { objectId: object.id, pathId: path.id }
    }
  }
  return null
}
