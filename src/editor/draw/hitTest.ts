import type { Path, Point } from '../../engine'
import type { Scene } from '../../render/scene'
import { objectTurn } from '../../render/drawObject'
import { objectShownAt } from '../../render/renderScene'
import { UI_SCALE } from '../uiScale'
import { objectInk } from './objectHit'
import { nearestOnPolyline } from './bezier'
import { boxCorners, orientedBox, toBoxFrame } from './transformPath'
import type { BoxCorner, BoxSide, OrientedBox } from './transformPath'

/** How near (in screen pixels) the pointer must be to the box corner or a line. */
export const HIT_PX = 8
/** The box hugs what it selects (James, 2026-11-27): its edges sit on the path's or object's own bounds, no gap. */
export const BOX_PAD_PX = 0
/**
 * The area you can grab still reaches this far (screen pixels) outside the box, as it did when the box itself sat 8 px out,
 * so the thinner box and tiny handles are just as easy to hit. Rotating starts just outside this area's corners.
 */
export const GRAB_PAD_PX = 8

/** `box` grown by `pad` scene units on every side (the grab area round a hugging box). */
export function grownBox(box: OrientedBox, pad: number): OrientedBox {
  return { ...box, hw: box.hw + pad, hh: box.hh + pad }
}
/**
 * Just outside each corner of the box, up to this far (screen pixels, at the UI scale), the pointer rotates the path,
 * like Figma. On a corner handle itself it resizes.
 */
export const ROTATE_RING_PX = 16 * UI_SCALE

/** The Move box of a path as drawn: turned with the path, on its points' own bounds (BOX_PAD_PX), in scene units. */
export function moveBox(path: { points: readonly Point[]; rotation?: number }, zoom: number): OrientedBox | null {
  return orientedBox(path.points, path.rotation ?? 0, BOX_PAD_PX / (zoom > 0 ? zoom : 1))
}

/**
 * The box the Move tool draws round the selection: one path's own (turned) box, or for two or more paths one plain box
 * round all of them (James, 2026-11-25) that also holds every object on them as the preview draws it at moment `t` (James,
 * 2026-12-04: picking several objects shows one box round them all, ready to group). Hidden paths are left out. Null when
 * nothing visible is selected.
 */
export function selectionBox(scene: Scene, ids: readonly string[], hidden: ReadonlySet<string>, zoom: number, t?: number): OrientedBox | null {
  const paths = scene.paths.filter((p) => ids.includes(p.id) && !hidden.has(p.id))
  if (paths.length === 0) return null
  if (ids.length === 1 && paths.length === 1) return moveBox(paths[0] as Path, zoom)
  const points: Point[] = paths.flatMap((p) => p.points)
  if (t !== undefined) {
    const on = new Set(paths.map((p) => p.id))
    for (const o of scene.objects) {
      if (!on.has(o.pathId)) continue
      const shown = objectShownAt(scene, o.id, t)
      if (!shown || !shown.visible) continue
      const path = paths.find((p) => p.id === o.pathId)
      const k = shown.scale > 0 ? shown.scale : 1
      const ink = objectInk(o)
      const turn = ((o.faceDirection ?? path?.motion.faceDirection) ? shown.pose.angle : 0) + objectTurn(o)
      const cos = Math.cos(turn)
      const sin = Math.sin(turn)
      for (const [x, y] of [[ink.left, ink.top], [ink.right, ink.top], [ink.right, ink.bottom], [ink.left, ink.bottom]] as const) {
        points.push({ x: shown.pose.x + (x * cos - y * sin) * k, y: shown.pose.y + (x * sin + y * cos) * k })
      }
    }
  }
  return orientedBox(points, 0, BOX_PAD_PX / (zoom > 0 ? zoom : 1))
}

export type Hit =
  | { kind: 'corner'; pathId: string; corner: BoxCorner }
  | { kind: 'rotate'; pathId: string }
  | { kind: 'edge'; pathId: string; side: BoxSide }
  | { kind: 'line'; pathId: string; at: number }
  | { kind: 'box'; pathId: string }
  | { kind: 'empty' }

export interface HitContext {
  scene: Scene
  selectedPathId: string | null
  /** Two or more: the group box is hit instead of one path's box (its hits carry the first id). */
  selectedPathIds?: readonly string[]
  hiddenPathIds: ReadonlySet<string>
  /** Screen pixels per scene unit. */
  zoom: number
  /** The preview's moment, so the group box holds the objects where they are drawn. Absent: the paths' points only. */
  t?: number
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** The edge line of the box under `local` (a point in the box's frame), within `slack` either side of it. */
export function edgeAt(box: OrientedBox, local: Point, slack: number): BoxSide | null {
  const alongY = Math.abs(local.y) <= box.hh
  const alongX = Math.abs(local.x) <= box.hw
  if (alongY && Math.abs(local.x - box.hw) <= slack) return 'right'
  if (alongY && Math.abs(local.x + box.hw) <= slack) return 'left'
  if (alongX && Math.abs(local.y - box.hh) <= slack) return 'bottom'
  if (alongX && Math.abs(local.y + box.hh) <= slack) return 'top'
  return null
}

/**
 * What is under the pointer `p` (scene units), in this order: any of the box's four corner handles (resize), the ring just outside any corner of the box (rotate), any path's line (the
 * top-most path first), an edge line of the selected box (stretch), inside the selected path's box, empty scene. Hidden paths are skipped.
 */
export function hitTest(p: Point, ctx: HitContext): Hit {
  const zoom = ctx.zoom > 0 ? ctx.zoom : 1
  const r = HIT_PX / zoom
  const visible = ctx.scene.paths.filter((path) => !ctx.hiddenPathIds.has(path.id))
  const group = ctx.selectedPathIds && ctx.selectedPathIds.length > 1 ? ctx.selectedPathIds : null
  const selected = group ? visible.find((path) => group.includes(path.id)) : visible.find((path) => path.id === ctx.selectedPathId)
  const box = group ? selectionBox(ctx.scene, group, ctx.hiddenPathIds, zoom, ctx.t) : selected ? moveBox(selected, zoom) : null
  let inside = false
  if (selected && box) {
    const corners = boxCorners(box)
    // Any of the four corner handles resizes (James, 2026-11-25); the nearest one wins.
    let best = -1
    let bestD = r
    corners.forEach((c, k) => {
      const dd = dist(p, c)
      if (dd <= bestD) {
        bestD = dd
        best = k
      }
    })
    if (best >= 0) return { kind: 'corner', pathId: selected.id, corner: best as BoxCorner }
    // the grab and rotate areas keep their old size: they are measured from the box grown by GRAB_PAD_PX
    const grab = grownBox(box, GRAB_PAD_PX / zoom)
    const local = toBoxFrame(grab, p)
    inside = Math.abs(local.x) <= grab.hw && Math.abs(local.y) <= grab.hh
    const ring = ROTATE_RING_PX / zoom
    if (!inside && boxCorners(grab).some((c) => dist(p, c) <= ring)) return { kind: 'rotate', pathId: selected.id }
  }
  for (const path of visible) {
    // an object on the spot has no line to grab
    if (path.spot) continue
    const near = nearestOnPolyline(path.points, p)
    if (near && near.distance <= r) return { kind: 'line', pathId: path.id, at: near.at }
  }
  // The edge lines stretch the selected path (James, 2026-11-25): the whole line is the target, with HIT_PX of slack either
  // side. A path line under the pointer comes first, so a path can still be grabbed where it touches its box.
  // The stretch areas stay where they were (round the grab area's edges, GRAB_PAD_PX out), so a box that now sits on the
  // path's own line can still be stretched just outside it.
  if (selected && box) {
    const grab = grownBox(box, GRAB_PAD_PX / zoom)
    const side = edgeAt(grab, toBoxFrame(grab, p), r)
    if (side) return { kind: 'edge', pathId: selected.id, side }
  }
  if (selected && inside) return { kind: 'box', pathId: selected.id }
  return { kind: 'empty' }
}
