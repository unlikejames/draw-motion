/**
 * Scenes side by side (James, 2026-11-26; Figma 324:6125): every scene of the project sits on the canvas in one row, left to
 * right in project order, tops lined up, with a gap between them, like frames in Figma. Plain functions, so they are easy to
 * test. Positions are in scene pixels ("row units"); the editor's view stays the view of the active scene, and the other
 * scenes are drawn at their offset from it.
 */

/** The gap between two scenes, in scene pixels (Figma 324:6125: 40 px between two 1920-wide scenes drawn 370 wide). */
export const SCENE_GAP = 200

export interface RowItem {
  id: string
  width: number
  height: number
}

export interface Placed extends RowItem {
  /** The scene's left edge in the row. Tops are all at 0. */
  x: number
}

/** Each scene's place in the row. */
export function sceneRow(items: readonly RowItem[], gap = SCENE_GAP): Placed[] {
  let x = 0
  return items.map((item) => {
    const placed = { ...item, x }
    x += item.width + gap
    return placed
  })
}

/** The box round every scene: the row's width and the tallest scene's height. */
export function rowSize(row: readonly Placed[]): { width: number; height: number } {
  const last = row[row.length - 1]
  return { width: last ? last.x + last.width : 1, height: Math.max(1, ...row.map((r) => r.height)) }
}

/** How far a scene sits from the active one, in scene pixels (positive: to the right). */
export function offsetFrom(row: readonly Placed[], activeId: string, id: string): number {
  const a = row.find((r) => r.id === activeId)?.x ?? 0
  const b = row.find((r) => r.id === id)?.x ?? 0
  return b - a
}

export interface ViewLike {
  scale: number
  x: number
  y: number
}

/** A scene's rectangle on screen, given the active scene's view. */
export function sceneRect(row: readonly Placed[], activeId: string, view: ViewLike, id: string): { left: number; top: number; width: number; height: number } | null {
  const item = row.find((r) => r.id === id)
  if (!item) return null
  return { left: view.x + offsetFrom(row, activeId, id) * view.scale, top: view.y, width: item.width * view.scale, height: item.height * view.scale }
}

/** The scene under a screen point, or null over the empty canvas. */
export function sceneAt(row: readonly Placed[], activeId: string, view: ViewLike, point: { x: number; y: number }): string | null {
  for (const item of row) {
    const r = sceneRect(row, activeId, view, item.id)
    if (r && point.x >= r.left && point.x <= r.left + r.width && point.y >= r.top && point.y <= r.top + r.height) return item.id
  }
  return null
}

/** The active scene's view that keeps the whole row where it is on screen when the active scene changes. */
export function viewAfterSwitch(row: readonly Placed[], from: string, to: string, view: ViewLike): ViewLike {
  return { ...view, x: view.x + offsetFrom(row, from, to) * view.scale }
}

/** The active scene's view from a view of the whole row (its left edge at `rowView.x`). */
export function activeViewFromRow(row: readonly Placed[], activeId: string, rowView: ViewLike): ViewLike {
  const a = row.find((r) => r.id === activeId)?.x ?? 0
  return { ...rowView, x: rowView.x + a * rowView.scale }
}
