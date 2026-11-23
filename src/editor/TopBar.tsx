import { useEditor, useEditorStoreApi } from '../store/StoreContext'
import { figma } from './figma'

export const COMING_SOON = 'Coming soon'

/**
 * The top bar (Figma 26:1194): undo, redo, Export and the scene picker.
 * Export and the picker are shown exactly as designed but are not available yet.
 */
export function TopBar() {
  const store = useEditorStoreApi()
  const canUndo = useEditor((s) => s.undoStack.length > 0)
  const canRedo = useEditor((s) => s.redoStack.length > 0)

  return (
    <header className="dm-topbar" aria-label="Top bar">
      <div className="dm-topbar__actions">
        <button type="button" className="dm-round-button dm-hit" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={() => store.getState().undo()}>
          <img src={figma.top.undo} alt="" width={24} height={24} />
        </button>
        <button type="button" className="dm-round-button dm-hit" aria-label="Redo" title="Redo" disabled={!canRedo} onClick={() => store.getState().redo()}>
          <img src={figma.top.redo} alt="" width={24} height={24} />
        </button>
      </div>
      <span className="dm-topbar__divider" aria-hidden="true">
        <img src={figma.top.divider} alt="" />
      </span>
      <div className="dm-topbar__group">
        <button type="button" className="dm-export dm-hit" aria-disabled="true" title={COMING_SOON}>
          <img src={figma.top.rocket} alt="" width={24} height={24} />
          Export
        </button>
        <button type="button" className="dm-scene-picker dm-hit" aria-disabled="true" title={COMING_SOON}>
          <span className="dm-scene-picker__name">
            <img src={figma.top.checkbox} alt="" width={24} height={24} />
            Scene 1
          </span>
          <img src={figma.top.caret} alt="" width={20} height={20} />
        </button>
      </div>
    </header>
  )
}
