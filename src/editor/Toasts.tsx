import { useEffect } from 'react'
import { useEditor, useEditorStoreApi } from '../store/StoreContext'
import { figma } from './figma'

/** How long a toast stays before it goes away by itself. */
export const TOAST_MS = 3000

export const TOAST_OUTSIDE = 'You can only draw inside a scene'
export const TOAST_SHIFT = "Hold 'SHIFT' to draw straight lines"

/**
 * One short message at the top centre, below the top bar. A red one for a mistake, a white one for a hint. It goes away after
 * about 3 seconds, has a close x, and a new one replaces the old. Screen readers hear it (`role="status"`).
 * No Figma frame: the look borrows Figma's danger colours (#FCA5A5 on #7F1D1D) and the hint bar.
 */
export function Toasts() {
  const store = useEditorStoreApi()
  const toast = useEditor((s) => s.toast)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => store.getState().dismissToast(toast.id), TOAST_MS)
    return () => window.clearTimeout(timer)
  }, [toast, store])

  return (
    <div className="dm-toasts" role="status" aria-live="polite" aria-label="Messages">
      {toast && (
        <div className={`dm-toast dm-toast--${toast.kind}`} key={toast.id}>
          <span>{toast.text}</span>
          <button type="button" className="dm-toast__close dm-hit" aria-label="Close" onClick={() => store.getState().dismissToast(toast.id)}>
            <img src={figma.tileCancel} alt="" width={16} height={16} />
          </button>
        </div>
      )}
    </div>
  )
}
