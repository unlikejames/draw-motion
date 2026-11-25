import type { Point } from '../../engine'
import type { Scene } from '../../render/scene'
import { UI_SCALE } from '../uiScale'
import { nearestOnPolyline } from './bezier'
import { boxCorners, orientedBox, toBoxFrame } from './transformPath'
import type { OrientedBox } from './transformPath'

/** How near (in screen pixels) the pointer must be to the box corner or a line. */
export const HIT_PX = 8
/** The Move box sits this far (screen pixels) outside the path, so it never sits on the line (Figma 10: about 6px). */
export const BOX_PAD_PX = 8
/**
 * Just outside each corner of the box, up to this far (screen pixels, at the UI scale), the pointer rotates the path,
 * like Figma. On the bottom-right corner handle itself it still resizes.
 */
export const ROTATE_RING_PX = 16 * UI_SCALE

/** The Move box of a path as drawn: turned with the path, BOX_PAD_PX outside its points, in scene units. */
export function moveBox(path: { points: readonly Point[]; rotation?: number }, zoom: number): OrientedBox | null {
  return orientedBox(path.points, path.rotation ?? 0, BOX_PAD_PX / (zoom > 0 ? zoom : 1))
}

export type Hit =
  | { kind: 'corner'; pathId: string }
  | { kind: 'rotate'; pathId: string }
  | { kind: 'line'; pathId: string; at: number }
  | { kind: 'box'; pathId: string }
  | { kind: 'empty' }

export interface HitContext {
  scene: Scene
  selectedPathId: string | null
  hiddenPathIds: ReadonlySet<string>
  /** Screen pixels per scene unit. */
  zoom: number
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * What is under the pointer `p` (scene units), in this order: the box's bottom-right corner handle (resize), the ring just outside any corner of the box (rotate), any path's line (the
 * top-most path first), inside the selected path's box, empty scene. Hidden paths are skipped.
 */
export function hitTest(p: Point, ctx: HitContext): Hit {
  const zoom = ctx.zoom > 0 ? ctx.zoom : 1
  const r = HIT_PX / zoom
  const visible = ctx.scene.paths.filter((path) => !ctx.hiddenPathIds.has(path.id))
  const selected = visible.find((path) => path.id === ctx.selectedPathId)
  const box = selected ? moveBox(selected, zoom) : null
  let inside = false
  if (selected && box) {
    const corners = boxCorners(box)
    if (dist(p, corners[2]) <= r) return { kind: 'corner', pathId: selected.id }
    const local = toBoxFrame(box, p)
    inside = Math.abs(local.x) <= box.hw && Math.abs(local.y) <= box.hh
    const ring = ROTATE_RING_PX / zoom
    if (!inside && corners.some((c) => dist(p, c) <= ring)) return { kind: 'rotate', pathId: selected.id }
  }
  for (const path of visible) {
    const near = nearestOnPolyline(path.points, p)
    if (near && near.distance <= r) return { kind: 'line', pathId: path.id, at: near.at }
  }
  if (selected && inside) return { kind: 'box', pathId: selected.id }
  return { kind: 'empty' }
}
