import type { Point } from '../../engine'
import { objectsOnPath } from '../../render/scene'
import type { MotionObject, Scene } from '../../render/scene'
import { inkBounds } from '../../render/drawObject'
import { objectShownAt } from '../../render/renderScene'
import type { Ctx2D, InkBounds } from '../../render/drawObject'

let measurer: Ctx2D | null | undefined

/** A canvas context for measuring text, made once; null where there is none (tests). */
function measuringContext(): Ctx2D | null {
  if (measurer !== undefined) return measurer
  try {
    measurer = typeof document === 'undefined' ? null : (document.createElement('canvas').getContext('2d') as Ctx2D | null)
  } catch {
    measurer = null
  }
  return measurer
}

/**
 * The exact box of what the object paints, round its centre, before any turn (James, 2026-12-02: never bigger than the
 * object, no padding). Without a canvas to measure on, the estimate from `halfSize`.
 */
export function objectInk(object: MotionObject): InkBounds {
  const ctx = measuringContext()
  if (ctx) {
    const b = inkBounds(ctx, object)
    if ([b.left, b.top, b.right, b.bottom].every(Number.isFinite)) return b
  }
  const { hw, hh } = halfSize(object)
  return { left: -hw, top: -hh, right: hw, bottom: hh }
}

/** Half the width and height of an object as it is drawn (text is measured roughly: 0.6 of the font size per letter). */
export function halfSize(object: MotionObject): { hw: number; hh: number } {
  if (object.kind === 'image') return { hw: object.width / 2, hh: object.height / 2 }
  if (object.kind === 'shape') return { hw: object.size / 2, hh: (object.height ?? object.size) / 2 }
  if (object.kind === 'group') {
    // the box around the children, measured from the group's centre
    let hw = 0
    let hh = 0
    for (const c of object.children) {
      const h = halfSize(c)
      hw = Math.max(hw, Math.abs(c.at.x) + h.hw)
      hh = Math.max(hh, Math.abs(c.at.y) + h.hh)
    }
    return { hw, hh }
  }
  return { hw: (object.text.length * object.fontSize * 0.6) / 2, hh: object.fontSize / 2 }
}

/**
 * The object under `p` (scene units) at moment `t` of the preview, the top-most first (the first path draws on top, and on a
 * path the later objects draw over the earlier ones). Hidden paths are skipped, and so is anything not on screen at that
 * moment (James, 2026-12-04: a click picks only what the scene shows). The box is not turned with the object, which is close
 * enough for a click. Null when there is none.
 */
export function objectAt(scene: Scene, t: number, p: Point, hiddenPathIds: ReadonlySet<string>): { objectId: string; pathId: string } | null {
  for (const path of scene.paths) {
    if (hiddenPathIds.has(path.id) || path.points.length < 2) continue
    const objects = objectsOnPath(scene, path.id)
    for (let slot = objects.length - 1; slot >= 0; slot--) {
      const object = objects[slot]
      const shown = objectShownAt(scene, object.id, t)
      if (!shown || !shown.visible) continue
      const { pose, scale } = shown
      const ink = objectInk(object)
      const k = scale > 0 ? scale : 1
      if (p.x - pose.x >= ink.left * k && p.x - pose.x <= ink.right * k && p.y - pose.y >= ink.top * k && p.y - pose.y <= ink.bottom * k) return { objectId: object.id, pathId: path.id }
    }
  }
  return null
}
