import { useCallback } from 'react'
import type { Scene } from '../../render/scene'
import type { EditorStoreApi } from '../../store/editorStore'

/**
 * "Use this" in the editor: the version that shows becomes the scene as ONE undo step (undo brings back the scene as it was),
 * the selection is cleared (the old paths may be gone), and the picture library, the other scenes and everything else stay.
 * Choosing the scene as it already is changes nothing, and adds no step.
 */
export function applyVersion(store: EditorStoreApi, scene: Scene): void {
  const state = store.getState()
  state.edit(() => scene)
  // selection is not part of the document: the paths of the old scene may not exist any more
  if (state.selectedPathId !== null && !scene.paths.some((p) => p.id === state.selectedPathId)) state.selectPath(null)
}

export function useApplyVersion(store: EditorStoreApi): (scene: Scene) => void {
  return useCallback((scene: Scene) => applyVersion(store, scene), [store])
}
