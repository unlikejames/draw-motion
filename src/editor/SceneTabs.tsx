import { useEditor, useEditorStoreApi } from '../store/StoreContext'

/**
 * Switching scenes (R8.4, R17.1: with "Create new scene" at the bottom, not in the top bar). With two or more scenes, a row of
 * scene tabs sits just above the wooden bar: each shows the scene's number and name; the one on the canvas is purple. A click
 * switches (not an undo step). Not in Figma: see docs/VISUAL_CHECK.md.
 */
export function SceneTabs() {
  const store = useEditorStoreApi()
  const scenes = useEditor((s) => s.scenes)
  const current = useEditor((s) => s.currentSceneId)
  if (scenes.length < 2) return null
  return (
    <nav className="dm-scenetabs" aria-label="Scenes">
      {scenes.map((s, i) => (
        <button
          key={s.id}
          type="button"
          className={s.id === current ? 'dm-scenetab dm-scenetab--on' : 'dm-scenetab'}
          aria-current={s.id === current ? 'true' : undefined}
          onClick={() => store.getState().switchScene(s.id)}
        >
          <span className="dm-scenetab__number">{i + 1}</span>
          {s.name}
        </button>
      ))}
    </nav>
  )
}
