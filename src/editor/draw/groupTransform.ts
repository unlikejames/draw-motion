import type { Path, Point } from '../../engine'
import type { MotionObject, Scene } from '../../render/scene'
import type { SceneEdit } from '../../store/documentEdits'
import { boundsOf, clampMove, rotatePath, scaleForCornerDrag, scaleObject, scalePath, stretchPath, translatePath } from './transformPath'
import type { BoxCorner, BoxSide, Bounds } from './transformPath'
import { MIN_PATH_SIZE, SNAP_DEG } from './transformPath'

/**
 * Group edits (James, 2026-11-25: several paths at once). Every one rebuilds from the paths (and objects) as they were when the
 * drag began, so a whole drag is one undo step. The group box is never turned: it is the plain box round every point.
 */

/** The box round every point of these paths. Null when there are none. */
export function groupBounds(paths: readonly Path[]): Bounds | null {
  return boundsOf(paths.flatMap((p) => p.points))
}

/** Puts every path of `next` in place of the path with the same id, keeping untouched paths as they are. */
function replaceAll(scene: Scene, next: readonly Path[]): Scene {
  const byId = new Map(next.map((p) => [p.id, p]))
  let changed = false
  const paths = scene.paths.map((p) => {
    const n = byId.get(p.id)
    if (!n || JSON.stringify(n) === JSON.stringify(p)) return p
    changed = true
    return n
  })
  return changed ? { ...scene, paths } : scene
}

/** Puts the scaled objects in place (by id). */
function replaceObjects(scene: Scene, next: readonly MotionObject[]): Scene {
  if (next.length === 0) return scene
  const byId = new Map(next.map((o) => [o.id, o]))
  let changed = false
  const objects = scene.objects.map((o) => {
    const n = byId.get(o.id)
    if (!n || JSON.stringify(n) === JSON.stringify(o)) return o
    changed = true
    return n
  })
  return changed ? { ...scene, objects } : scene
}

const finite = (d: Point) => Number.isFinite(d.x) && Number.isFinite(d.y)

/** Moves every path by `d` (the group's centre kept in the scene). Objects ride along by themselves. */
export function moveGroupFrom(originals: readonly Path[], d: Point): SceneEdit {
  return (scene) => {
    const box = groupBounds(originals)
    if (!box || !finite(d)) return scene
    const step = clampMove(box, d, scene)
    return replaceAll(scene, originals.map((p) => translatePath(p, step)))
  }
}

/** Resizes the group from `corner` (proportions kept, the opposite corner stays); every path's objects scale too. */
export function resizeGroupFrom(originals: readonly Path[], d: Point, objects: readonly MotionObject[], corner: BoxCorner, around?: Bounds): SceneEdit {
  return (scene) => {
    // the box on screen (it holds the objects too, James 4 Dec); the paths' own bounds when none is given
    const box = around ?? groupBounds(originals)
    if (!box || !finite(d)) return scene
    const right = corner === 1 || corner === 2
    const down = corner === 2 || corner === 3
    const s = scaleForCornerDrag(box, { x: right ? d.x : -d.x, y: down ? d.y : -d.y })
    const origin = { x: right ? box.left : box.right, y: down ? box.top : box.bottom }
    const next = replaceAll(scene, originals.map((p) => scalePath(p, origin, s)))
    return replaceObjects(next, objects.map((o) => scaleObject(o, s)))
  }
}

function stretchFor(size: number, d: number): number {
  if (!(size > 0) || !Number.isFinite(d)) return 1
  return Math.max(Math.min(1, MIN_PATH_SIZE / size), (size + d) / size)
}

/** Stretches the group from one edge (the opposite edge stays). Only the paths stretch; objects keep their size. */
export function stretchGroupFrom(originals: readonly Path[], d: Point, side: BoxSide, around?: Bounds): SceneEdit {
  return (scene) => {
    const box = around ?? groupBounds(originals)
    if (!box || !finite(d)) return scene
    const w = box.right - box.left
    const h = box.bottom - box.top
    let sx = 1
    let sy = 1
    let origin = { x: box.left, y: box.top }
    if (side === 'right') sx = stretchFor(w, d.x)
    else if (side === 'left') {
      sx = stretchFor(w, -d.x)
      origin = { x: box.right, y: box.top }
    } else if (side === 'bottom') sy = stretchFor(h, d.y)
    else {
      sy = stretchFor(h, -d.y)
      origin = { x: box.left, y: box.bottom }
    }
    if (sx === 1 && sy === 1) return scene
    return replaceAll(scene, originals.map((p) => stretchPath(p, origin, sx, sy, 0)))
  }
}

/** Turns the whole group by `delta` radians about `center` (Shift: steps of 15 degrees). */
export function rotateGroupFrom(originals: readonly Path[], center: Point, delta: number, snap = false): SceneEdit {
  return (scene) => {
    if (!Number.isFinite(delta) || !finite(center)) return scene
    const step = (SNAP_DEG * Math.PI) / 180
    const a = snap ? Math.round(delta / step) * step : delta
    return replaceAll(scene, originals.map((p) => rotatePath(p, center, a)))
  }
}
