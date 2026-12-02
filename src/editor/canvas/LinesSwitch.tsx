import { useEffect } from 'react'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { Tooltip } from '../../ui/Tooltip'

/** Is the key press meant for a field (typing a name, a number)? Then L is a letter, not the shortcut. */
function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return !!el && (el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')
}

/**
 * "Lines" by the zoom (James, 2 Dec, option B; Figma 552:11666): shows or hides every path line at once, like guides in
 * Keynote or Figma. The lines are only a guide while editing; they are never in the video. L does the same.
 */
export function LinesSwitch() {
  const store = useEditorStoreApi()
  const hidden = useEditor((s) => s.linesHidden)
  const toggle = () => store.getState().setLinesHidden(!store.getState().linesHidden)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'l' || e.metaKey || e.ctrlKey || e.altKey || e.repeat || typing(e.target)) return
      e.preventDefault()
      store.getState().setLinesHidden(!store.getState().linesHidden)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [store])
  return (
    <div className="dm-lines" onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
      <button type="button" className={hidden ? 'dm-lines__btn' : 'dm-lines__btn dm-lines__btn--on'} aria-pressed={!hidden} aria-describedby="dm-tip-lines" onClick={toggle}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          {hidden ? (
            <>
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
              <path d="M4 4l16 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </>
          ) : (
            <>
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
              <circle cx="12" cy="12" r="3" fill="currentColor" />
            </>
          )}
        </svg>
        <span>Lines</span>
      </button>
      <Tooltip className="dm-lines__tip" id="dm-tip-lines" text={hidden ? 'Show path lines' : 'Hide path lines'} keys="L" />
    </div>
  )
}
