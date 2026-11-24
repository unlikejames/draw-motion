import type { Point } from '../../engine'
import type { Scene } from '../../render/scene'
import { nearestOnPolyline } from './bezier'
import { boundsOf } from './transformPath'

/** How near (in screen pixels) the pointer must be to a point, a handle, the box corner or a line. */
export const HIT_PX = 8
/** The Move box sits this far (screen pixels) outside the path, so its corner handle never covers a point (Figma 10: about 6px). */
export const BOX_PAD_PX = 8

/** The box of the selected path as drawn: its points' bounds plus BOX_PAD_PX on every side, in scene units. */
export function paddedBox(points: readonly Point[], zoom: number): { left: number; top: number; right: number; bottom: number } | null {
  const b = boundsOf(points)
  if (!b) return null
  const pad = BOX_PAD_PX / (zoom > 0 ? zoom : 1)
  return { left: b.left - pad, top: b.top - pad, right: b.right + pad, bottom: b.bottom + pad }
}

export type Hit =
  | { kind: 'handle'; pathId: string; index: number; which: 'in' | 'out' }
  | { kind: 'point'; pathId: string; index: number }
  | { kind: 'corner'; pathId: string }
  | { kind: 'line'; pathId: string; at: number }
  | { kind: 'box'; pathId: string }
  | { kind: 'empty' }

export interface HitContext {
  scene: Scene
  selectedPathId: string | null
  /** The selected point of the selected path: only its handles can be hit. */
  selectedIndex: number | null
  hiddenPathIds: ReadonlySet<string>
  /** Screen pixels per scene unit. */
  zoom: number
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * What is under the pointer `p` (scene units), in this order: a handle of the selected point, a point of the selected path,
 * the box's corner handle, any path's line (the top-most path first), inside the selected path's box, empty scene.
 * Hidden paths are skipped.
 */
export function hitTest(p: Point, ctx: HitContext): Hit {
  const r = HIT_PX / (ctx.zoom > 0 ? ctx.zoom : 1)
  const visible = ctx.scene.paths.filter((path) => !ctx.hiddenPathIds.has(path.id))
  const selected = visible.find((path) => path.id === ctx.selectedPathId)
  if (selected?.source) {
    const anchors = selected.source.anchors
    const a = ctx.selectedIndex !== null ? anchors[ctx.selectedIndex] : undefined
    if (a && ctx.selectedIndex !== null) {
      for (const which of ['out', 'in'] as const) {
        const h = a[which]
        if (h && dist(p, { x: a.p.x + h.x, y: a.p.y + h.y }) <= r) return { kind: 'handle', pathId: selected.id, index: ctx.selectedIndex, which }
      }
    }
    let best = -1
    let bestD = r
    anchors.forEach((b, k) => {
      const d = dist(p, b.p)
      if (d <= bestD) {
        bestD = d
        best = k
      }
    })
    if (best >= 0) return { kind: 'point', pathId: selected.id, index: best }
  }
  const box = selected ? paddedBox(selected.points, ctx.zoom) : null
  if (selected && box && dist(p, { x: box.right, y: box.bottom }) <= r) return { kind: 'corner', pathId: selected.id }
  for (const path of visible) {
    const near = nearestOnPolyline(path.points, p)
    if (near && near.distance <= r) return { kind: 'line', pathId: path.id, at: near.at }
  }
  if (selected && box && p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom) return { kind: 'box', pathId: selected.id }
  return { kind: 'empty' }
}
