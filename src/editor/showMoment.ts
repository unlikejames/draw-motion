import type { MotionObject, Scene } from '../render/scene'
import { onScreenRange, sceneSeconds } from '../store/lookEdits'

/**
 * Where the preview should go when a row in the Paths or Layers list is clicked (James, 2026-12-04): nowhere (null) when one of
 * the objects is on screen already; otherwise just after the first of them has arrived (its Appear has played, at most half
 * its time on screen). `nowMs` is the preview's time; a looping scene starts again each lap.
 */
export function showMomentFor(scene: Scene, objects: readonly MotionObject[], nowMs: number): number | null {
  if (objects.length === 0) return null
  const length = sceneSeconds(scene)
  const lap = length * 1000
  const now = lap > 0 ? (((nowMs % lap) + lap) % lap) / 1000 : 0
  const ranges = objects.map((o) => ({ ...onScreenRange(o.look, length), settle: o.look?.enter && o.look.enter !== 'none' ? (o.look.enterDuration ?? 0.4) : 0 }))
  if (ranges.some((r) => now >= r.start && now < r.end)) return null
  const first = ranges.reduce((a, b) => (b.start < a.start ? b : a))
  const at = first.start + Math.min(first.settle, (first.end - first.start) / 2)
  return Math.round(at * 1000)
}
