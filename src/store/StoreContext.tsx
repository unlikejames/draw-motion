import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import { useStore } from 'zustand'
import type { EditorStore, EditorStoreApi } from './editorStore'

const StoreContext = createContext<EditorStoreApi | null>(null)

export function EditorStoreProvider({ store, children }: { store: EditorStoreApi; children: ReactNode }) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}

/** The editor's store itself, for code that reads it outside rendering (a frame loop). */
export function useEditorStoreApi(): EditorStoreApi {
  const store = useContext(StoreContext)
  if (!store) throw new Error('EditorStoreProvider is missing')
  return store
}

/** Reads one part of the editor state. Re-renders only when that part changes. */
export function useEditor<T>(selector: (state: EditorStore) => T): T {
  return useStore(useEditorStoreApi(), selector)
}
