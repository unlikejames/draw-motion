import { preparePath, smoothedPose } from '../../engine'
import type { Point } from '../../engine'
import { objectTurn } from '../../render/drawObject'
import { facingVersion } from '../../render/renderScene'
import { objectsOnPath } from '../../render/scene'
import type { MotionObject, Scene } from '../../render/scene'
import { updateObject } from '../../store/objectEdits'
import type { SceneEdit } from '../../store/documentEdits'
import { BOX_PAD_PX, GRAB_PAD_PX, HIT_PX, ROTATE_RING_PX, grownBox } from './hitTest'
import { halfSize } from './objectHit'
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
  const slot = objectsOnPath(scene, path.id).findIndex((o) => o.id === objectId)
  const pose = smoothedPose(facingVersion(path), preparePath(path.points), slot, t, objectId)
  const facing = object.faceDirection ?? path.motion.faceDirection
  const pad = BOX_PAD_PX / (zoom > 0 ? zoom : 1)
  const { hw, hh } = halfSize(object)
  return { center: { x: pose.x, y: pose.y }, hw: hw + pad, hh: hh + pad, angle: (facing ? pose.angle : 0) + objectTurn(object) }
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
export function resizedObject(original: MotionObject, box: OrientedBox, p: Point, pad: number): MotionObject {
  const local = toBoxFrame(box, p)
  const { hw, hh } = halfSize(original)
  const nw = Math.max(0, Math.abs(local.x) - pad)
  const nh = Math.max(0, Math.abs(local.y) - pad)
  if (original.kind === 'shape') return { ...original, size: nw * 2, height: nh * 2 }
  const s = Math.max(hw > 0 ? nw / hw : 1, hh > 0 ? nh / hh : 1)
  if (original.kind === 'image') return { ...original, width: original.width * s, height: original.height * s }
  return { ...original, fontSize: original.fontSize * s }
}

/** Resize edit: rebuilt from the object as it was when the drag began, so the drag is one undo step. */
export function resizeObjectFrom(original: MotionObject, box: OrientedBox, p: Point, pad: number): SceneEdit {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return (scene) => scene
  const next = resizedObject(original, box, p, pad)
  const patch = next.kind === 'shape' ? { size: next.size, height: next.height } : next.kind === 'image' ? { width: next.width, height: next.height } : { fontSize: next.fontSize }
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
