type Api = {
  getState: () => {
    deleteScene: (id: string) => boolean
    restoreScene: () => boolean
    showToast: (kind: 'hint', text: string, action?: { label: string; run: () => void }) => number
  }
}

/** Deletes a scene and says so, with Undo in the message to put it back (James, 2 Dec). */
export function deleteSceneWithUndo(api: Api, id: string, name: string): void {
  if (!api.getState().deleteScene(id)) return
  api.getState().showToast('hint', `${name} deleted`, { label: 'Undo', run: () => api.getState().restoreScene() })
}
