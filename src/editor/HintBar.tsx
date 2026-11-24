import type { EditorState } from '../store/editorStore'

/** Figma 07 (85:4151): a selected path, no sub-tool. */
export const HINT_EDIT_POINTS = 'Drag points and handles  ·  Alt-click a point to switch corner/smooth  ·  Delete removes a point  ·  Esc when done'
/** Figma 11 (137:2089): the Pause point sub-tool. */
export const HINT_PAUSE_POINT = 'Pause point  ·  Click a point to make objects stop there  ·  Click again to remove  ·  Esc when done'

/**
 * The hint under the scene, or null for none. Only the hints Figma shows: editing points (Move with a selected path that has
 * points) and Pause point. Add and Remove point explain themselves in their tooltip.
 */
export function hintFor(state: Pick<EditorState, 'tool' | 'draft' | 'subTool' | 'selectedPathId' | 'document' | 'hiddenPathIds'>): string | null {
  if (state.draft || state.tool !== 'move' || state.selectedPathId === null || state.hiddenPathIds.has(state.selectedPathId)) return null
  if (state.subTool === 'pausePoint') return HINT_PAUSE_POINT
  if (state.subTool !== null) return null
  const path = state.document.paths.find((p) => p.id === state.selectedPathId)
  return path?.source ? HINT_EDIT_POINTS : null
}

/** The white hint bar under the scene (Figma "Hint bar" 85:4150): 13px Inter Medium, 7px by 12px padding, 10px corners. */
export function HintBar({ text, left, top }: { text: string | null; left: number; top: number }) {
  if (text === null) return null
  return (
    <div className="dm-hintbar" role="note" style={{ left, top }}>
      {text}
    </div>
  )
}
