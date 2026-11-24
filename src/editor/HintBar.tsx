import type { EditorState } from '../store/editorStore'

/** Figma 11 (137:2089): the Pause point sub-tool. */
export const HINT_PAUSE_POINT = 'Pause point  ·  Click a point to make objects stop there  ·  Click again to remove  ·  Esc when done'

/**
 * The hint under the scene, or null for none. Only the Pause point sub-tool has one (Figma 11). Editing points has none: James
 * removed that hint and hid it on Figma 07 (2026-11-24). Add and Remove point explain themselves in their tooltip.
 */
export function hintFor(state: Pick<EditorState, 'tool' | 'draft' | 'subTool' | 'selectedPathId' | 'document' | 'hiddenPathIds'>): string | null {
  if (state.draft || state.tool !== 'move' || state.selectedPathId === null || state.hiddenPathIds.has(state.selectedPathId)) return null
  return state.subTool === 'pausePoint' ? HINT_PAUSE_POINT : null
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
