import { useEditor, useEditorStoreApi } from '../store/StoreContext'
import { ChevronDownIcon, RedoIcon, RocketIcon, SceneSquareIcon, UndoIcon } from './icons'

export const COMING_SOON = 'Coming soon'

/** The top bar: undo, redo, Export and the scene picker. Export and the picker are shown but not available yet. */
export function TopBar() {
  const store = useEditorStoreApi()
  const canUndo = useEditor((s) => s.undoStack.length > 0)
  const canRedo = useEditor((s) => s.redoStack.length > 0)

  return (
    <header className="dm-topbar" aria-label="Top bar">
      <button type="button" className="dm-round-button" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={() => store.getState().undo()}>
        <UndoIcon />
      </button>
      <button type="button" className="dm-round-button" aria-label="Redo" title="Redo" disabled={!canRedo} onClick={() => store.getState().redo()}>
        <RedoIcon />
      </button>
      <span className="dm-topbar__divider" aria-hidden="true" />
      <div className="dm-topbar__group">
        <button type="button" className="dm-export" aria-disabled="true" title={COMING_SOON}>
          <RocketIcon />
          Export
        </button>
        <button type="button" className="dm-scene-picker" aria-disabled="true" title={COMING_SOON}>
          <SceneSquareIcon />
          Scene 1
          <ChevronDownIcon />
        </button>
      </div>
    </header>
  )
}
