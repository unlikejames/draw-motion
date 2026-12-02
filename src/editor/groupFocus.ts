import { useSyncExternalStore } from 'react'
import type { Point } from '../engine'
import type { GroupChild, MotionObject } from '../render/scene'
import type { OrientedBox } from './draw/transformPath'
import { objectBox } from './draw/objectBox'
import { objectInk } from './draw/objectHit'
import { objectTurn } from '../render/drawObject'

/**
 * One object picked inside a group (James, 2026-12-02; the Figma way): double-click or Enter goes in, Esc or Shift+Enter goes
 * back to the group. View state only; it holds while that group stays selected.
 */
export interface ChildFocus {
  groupId: string
  childId: string
}

let focus: ChildFocus | null = null
const listeners = new Set<() => void>()

export function setChildFocus(next: ChildFocus | null): void {
  if (next?.groupId === focus?.groupId && next?.childId === focus?.childId) return
  focus = next
  listeners.forEach((l) => l())
}

export function childFocus(): ChildFocus | null {
  return focus
}

export function useChildFocus(): ChildFocus | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => focus,
    () => null,
  )
}

const rotate = (p: Point, a: number): Point => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) })

/** Where the group's own centre (its pose) is drawn, and its turn, at moment `t`. */
function groupFrame(scene: Parameters<typeof objectBox>[0], group: MotionObject, t: number): { pose: Point; angle: number } | null {
  const box = objectBox(scene, group.id, t, 1)
  if (!box) return null
  const ink = objectInk(group)
  const mid = rotate({ x: (ink.left + ink.right) / 2, y: (ink.top + ink.bottom) / 2 }, box.angle)
  return { pose: { x: box.center.x - mid.x, y: box.center.y - mid.y }, angle: box.angle }
}

/** The child of the group under `p` (scene units) at moment `t`, the top-most first; null when none. */
export function childAt(scene: Parameters<typeof objectBox>[0], group: MotionObject, t: number, p: Point): GroupChild | null {
  if (group.kind !== 'group') return null
  const frame = groupFrame(scene, group, t)
  if (!frame) return null
  const local = rotate({ x: p.x - frame.pose.x, y: p.y - frame.pose.y }, -frame.angle)
  for (let k = group.children.length - 1; k >= 0; k--) {
    const c = group.children[k] as GroupChild
    const q = rotate({ x: local.x - c.at.x, y: local.y - c.at.y }, -objectTurn(c))
    const ink = objectInk(c)
    if (q.x >= ink.left && q.x <= ink.right && q.y >= ink.top && q.y <= ink.bottom) return c
  }
  return null
}

/** The box of one child as drawn at moment `t`, hugging its paint. */
export function childBox(scene: Parameters<typeof objectBox>[0], group: MotionObject, childId: string, t: number): OrientedBox | null {
  if (group.kind !== 'group') return null
  const c = group.children.find((x) => x.id === childId)
  const frame = groupFrame(scene, group, t)
  if (!c || !frame) return null
  const ink = objectInk(c)
  const turn = objectTurn(c)
  const mid = rotate({ x: (ink.left + ink.right) / 2, y: (ink.top + ink.bottom) / 2 }, turn)
  const at = rotate({ x: c.at.x + mid.x, y: c.at.y + mid.y }, frame.angle)
  return { center: { x: frame.pose.x + at.x, y: frame.pose.y + at.y }, hw: (ink.right - ink.left) / 2, hh: (ink.bottom - ink.top) / 2, angle: frame.angle + turn }
}
