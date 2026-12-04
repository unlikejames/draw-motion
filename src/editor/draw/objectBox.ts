import { scaledBy } from '../../store/objectEdits'
import type { Point } from '../../engine'
import { objectTurn } from '../../render/drawObject'
import { objectShownAt } from '../../render/renderScene'
import type { MotionObject, Scene } from '../../render/scene'
import { updateObject } from '../../store/objectEdits'
import type { SceneEdit } from '../../store/documentEdits'
import { BOX_PAD_PX, GRAB_PAD_PX, HIT_PX, ROTATE_RING_PX, grownBox } from './hitTest'
import { objectInk } from './objectHit'
import { SNAP_DEG, boxCorners, toBoxFrame } from './transformPath'
import type { BoxCorner, OrientedBox } from './transformPath'

/**
 * The box of a selected object (Spec 4 task 7): turned with the object as it is drawn at moment `t` (its turn along the path
 * when it faces its direction, plus its own rotation), hugging its own bounds (BOX_PAD_PX is 0). Null when the object or
 * its path is missing.
 */
export function objectBox(scene: Scene, objectId: string, t: number, zoom: number): OrientedBox | null {
  const object = scene.objects.find((o) => o.id === objectId)
  const path = object ? scene.paths.find((p) => p.id === object.pathId) : undefined
  if (!object || !path || path.points.length < 2) return null
  // drawn where the preview draws it; nothing to box while it is off screen (James, 2026-12-04)
  const shown = objectShownAt(scene, objectId, t)
  if (!shown || !shown.visible) return null
  const pose = shown.pose
  const facing = object.faceDirection ?? path.motion.faceDirection
  const pad = BOX_PAD_PX / (zoom > 0 ? zoom : 1)
  // the box hugs the paint exactly (a text's letters, not its line box); its middle may sit off the pose, turned with it
  const k = shown.scale > 0 ? shown.scale : 1
  const raw = objectInk(object)
  const ink = { left: raw.left * k, top: raw.top * k, right: raw.right * k, bottom: raw.bottom * k }
  const angle = (facing ? pose.angle : 0) + objectTurn(object)
  const mx = (ink.left + ink.right) / 2
  const my = (ink.top + ink.bottom) / 2
  const center = { x: pose.x + mx * Math.cos(angle) - my * Math.sin(angle), y: pose.y + mx * Math.sin(angle) + my * Math.cos(angle) }
  return { center, hw: (ink.right - ink.left) / 2 + pad, hh: (ink.bottom - ink.top) / 2 + pad, angle }
}

export type ObjectHit = { kind: 'corner'; corner: BoxCorner } | { kind: 'rotate' } | { kind: 'inside' }

/** What of the object's box is under `p`: a corner handle (resize), the ring just outside a corner (rotate), inside. No edges. */
export function objectBoxHit(p: Point, box: OrientedBox, zoom: number): ObjectHit | null {
  const z = zoom > 0 ? zoom : 1
  const corners = boxCorners(box)
  let best = -1
  let bestD = HIT_PX / z
  corners.forEach((c, k) => {
    const d = Math.hypot(p.x - c.x, p.y - c.y)
    if (d <= bestD) {
      bestD = d
      best = k
    }
  })
  if (best >= 0) return { kind: 'corner', corner: best as BoxCorner }
  // the grab and rotate areas keep their old size round the hugging box (GRAB_PAD_PX)
  const grab = grownBox(box, GRAB_PAD_PX / z)
  const local = toBoxFrame(grab, p)
  const inside = Math.abs(local.x) <= grab.hw && Math.abs(local.y) <= grab.hh
  if (inside) return { kind: 'inside' }
  if (boxCorners(grab).some((c) => Math.hypot(p.x - c.x, p.y - c.y) <= ROTATE_RING_PX / z)) return { kind: 'rotate' }
  return null
}

/**
 * The object resized so the dragged corner of its box follows the pointer `p`. An object rides its path at its centre, so it
 * grows from the centre (both sides move). A picture and a text keep their proportions (the larger stretch wins); a shape
 * changes width and height apart (a circle can become an oval). Sizes stay in range (`clampObject`).
 */
export function resizedObject(original: MotionObject, box: OrientedBox, p: Point, pad: number, keepRatio = false): MotionObject {
  const local = toBoxFrame(box, p)
  // measured against the box as drawn (it hugs the paint)
  const hw = Math.max(0, box.hw - pad)
  const hh = Math.max(0, box.hh - pad)
  const nw = Math.max(0, Math.abs(local.x) - pad)
  const nh = Math.max(0, Math.abs(local.y) - pad)
  // a shape stretches freely; with Shift it keeps its proportions like everything else (James, 2026-12-02)
  if (original.kind === 'shape' && !keepRatio) return { ...original, size: nw * 2, height: nh * 2 }
  const s = Math.max(hw > 0 ? nw / hw : 1, hh > 0 ? nh / hh : 1)
  if (original.kind === 'shape') return { ...original, size: original.size * s, height: (original.height ?? original.size) * s }
  if (original.kind === 'image') return { ...original, width: original.width * s, height: original.height * s }
  if (original.kind === 'group') return scaledBy(original, s)
  return { ...original, fontSize: original.fontSize * s }
}

/** Resize edit: rebuilt from the object as it was when the drag began, so the drag is one undo step. */
export function resizeObjectFrom(original: MotionObject, box: OrientedBox, p: Point, pad: number, keepRatio = false): SceneEdit {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return (scene) => scene
  const next = resizedObject(original, box, p, pad, keepRatio)
  const patch =
    next.kind === 'shape' ? { size: next.size, height: next.height } : next.kind === 'image' ? { width: next.width, height: next.height } : next.kind === 'group' ? { children: next.children } : { fontSize: next.fontSize }
  return updateObject(original.id, patch)
}

/** The object's rotation (degrees) after a turn of `delta` radians from where it was; Shift lands it on 15 degree steps. */
export function turnedRotation(from: number, delta: number, snap: boolean): number {
  const deg = from + (delta * 180) / Math.PI
  return snap ? Math.round(deg / SNAP_DEG) * SNAP_DEG : deg
}

/** Rotate edit: the object as it was when the drag began, turned by `delta` radians (on top of its motion). */
export function rotateObjectFrom(original: MotionObject, delta: number, snap: boolean): SceneEdit {
  if (!Number.isFinite(delta)) return (scene) => scene
  return updateObject(original.id, { rotation: turnedRotation(original.rotation ?? 0, delta, snap) })
}
