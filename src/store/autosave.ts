import type { EditorStoreApi } from './editorStore'
import { CANT_SAVE, SAVE_DELAY_MS, snapshotProject, stamped } from './projectStorage'
import type { ProjectStorage } from './projectStorage'

export interface Autosave {
  /** Saves now if something is waiting (page hide). */
  flush(): Promise<void>
  /** Saves a picture the user added (once, by its id). */
  saveImage(id: string, blob: Blob): void
  stop(): void
}

/**
 * Watches the store and saves the project at most SAVE_DELAY_MS after a change (trailing), and at once when the page is hidden
 * (R11.1). Only what is saved counts as a change: scenes, the canvas scene, hidden paths, "More options" and recent colours;
 * selection, zoom and playing do not. A storage error shows the "can't be saved" toast once and the app keeps working (R11.5).
 */
export function startAutosave(store: EditorStoreApi, storage: ProjectStorage, opts: { delayMs?: number; target?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null; now?: () => number } = {}): Autosave {
  const delay = opts.delayMs ?? SAVE_DELAY_MS
  const now = opts.now ?? Date.now
  const target = opts.target === undefined ? (typeof window === 'undefined' ? null : window) : opts.target
  let timer: ReturnType<typeof setTimeout> | null = null
  let warned = false
  let stopped = false
  const fail = () => {
    if (warned) return
    warned = true
    store.getState().showToast('error', CANT_SAVE)
  }
  const save = async () => {
    timer = null
    try {
      await storage.saveProject(stamped(snapshotProject(store.getState()), now()))
    } catch {
      fail()
    }
  }
  const schedule = () => {
    if (stopped || timer !== null) return
    timer = setTimeout(() => void save(), delay)
  }
  const unsubscribe = store.subscribe((s, prev) => {
    if (s.document !== prev.document || s.scenes !== prev.scenes || s.currentSceneId !== prev.currentSceneId || s.hiddenPathIds !== prev.hiddenPathIds || s.moreOptionsOpen !== prev.moreOptionsOpen || s.recentColours !== prev.recentColours) schedule()
  })
  const flush = async () => {
    if (timer === null) return
    clearTimeout(timer)
    await save()
  }
  const onHide = () => void flush()
  target?.addEventListener('pagehide', onHide)
  return {
    flush,
    saveImage(id, blob) {
      storage.saveImage(id, blob).catch(fail)
    },
    stop() {
      stopped = true
      if (timer !== null) clearTimeout(timer)
      timer = null
      unsubscribe()
      target?.removeEventListener('pagehide', onHide)
    },
  }
}
