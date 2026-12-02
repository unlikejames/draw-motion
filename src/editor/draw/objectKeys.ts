import { halfSize } from './objectHit'
import type { MotionObject } from '../../render/scene'
import type { SceneEdit } from '../../store/documentEdits'
import { scaleObject } from './transformPath'

/**
 * Keyboard sizing and turning of the selected object (James, 2026-11-25; wired to the keys in Spec 4 task 7, once objects
 * can be selected): + bigger, - smaller, [ turn left, ] turn right. Each press is one undo step.
 */
export type ObjectKey = 'bigger' | 'smaller' | 'turnLeft' | 'turnRight'

/** One press makes the object 10% bigger, or undoes that. */
export const SIZE_STEP = 1.1
/** One press turns it 15 degrees, the same step as Shift while rotating with the pointer. */
export const TURN_STEP_DEG = 15
/** The largest side (px) of a picture or shape, and the largest text size. */
export const MAX_SIDE = 4096
export const MAX_FONT_SIZE = 400

/** The keys and what they do. Cmd or Ctrl with + and - stays the zoom; typing in a field leaves them alone. */
export function objectKeyFor(e: { key: string; metaKey: boolean; ctrlKey: boolean; altKey?: boolean }): ObjectKey | null {
  if (e.metaKey || e.ctrlKey || e.altKey) return null
  if (e.key === '+' || e.key === '=') return 'bigger'
  if (e.key === '-' || e.key === '_') return 'smaller'
  if (e.key === '[') return 'turnLeft'
  if (e.key === ']') return 'turnRight'
  return null
}

/** The shortcuts, in plain words, for a shortcuts help list. */
export const OBJECT_SHORTCUTS: readonly { keys: string; does: string }[] = [
  { keys: '+', does: 'Make it bigger' },
  { keys: '-', does: 'Make it smaller' },
  { keys: '[', does: 'Turn left' },
  { keys: ']', does: 'Turn right' },
]

/** -180 (exclusive) to 180 degrees. */
function wrapDegrees(d: number): number {
  const r = ((((d + 180) % 360) + 360) % 360) - 180
  return r === -180 ? 180 : r
}

function largestSide(o: MotionObject): number {
  if (o.kind === 'image') return Math.max(o.width, o.height)
  if (o.kind === 'shape') return Math.max(o.size, o.height ?? o.size)
  if (o.kind === 'group') {
    const h = halfSize(o)
    return 2 * Math.max(h.hw, h.hh)
  }
  return o.fontSize
}

/** The object after one press. Same object when nothing can change (already at the largest or smallest size). */
export function nudged(o: MotionObject, key: ObjectKey): MotionObject {
  if (key === 'turnLeft' || key === 'turnRight') {
    const rotation = wrapDegrees((o.rotation ?? 0) + (key === 'turnLeft' ? -TURN_STEP_DEG : TURN_STEP_DEG))
    if (rotation === 0) {
      const { rotation: _old, ...rest } = o
      void _old
      return rest as MotionObject
    }
    return { ...o, rotation }
  }
  const max = o.kind === 'text' ? MAX_FONT_SIZE : MAX_SIDE
  const side = largestSide(o)
  const s = key === 'bigger' ? Math.min(SIZE_STEP, max / side) : 1 / SIZE_STEP
  if (key === 'bigger' && s <= 1) return o
  const next = scaleObject(o, s)
  return JSON.stringify(next) === JSON.stringify(o) ? o : next
}

/** One key press on the selected object, as one undo step. Unknown id or no change: the same scene. */
export function nudgeObject(objectId: string, key: ObjectKey): SceneEdit {
  return (scene) => {
    const index = scene.objects.findIndex((o) => o.id === objectId)
    const old = scene.objects[index]
    if (!old) return scene
    const next = nudged(old, key)
    return next === old ? scene : { ...scene, objects: scene.objects.map((o, k) => (k === index ? next : o)) }
  }
}
