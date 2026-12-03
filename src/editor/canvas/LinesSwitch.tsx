import { useEffect, useState } from 'react'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { Tooltip } from '../../ui/Tooltip'

/** Is the key press meant for a field (typing a name, a number)? Then L is a letter, not the shortcut. */
function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return !!el && (el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')
}

const TIP_KEY = 'draw-motion:lines-tip-seen'
let tipSeenThisPage = false

/** True until the Lines tip has been shown once in this browser. */
export function needsLinesTip(): boolean {
  if (tipSeenThisPage) return false
  try {
    return window.localStorage.getItem(TIP_KEY) !== '1'
  } catch {
    return true
  }
}

function linesTipSeen(): void {
  tipSeenThisPage = true
  try {
    window.localStorage.setItem(TIP_KEY, '1')
  } catch {
    // blocked: this page remembers
  }
}

/** How long after the first path the tip waits, so it never lands on top of the drawing. */
export const LINES_TIP_DELAY_MS = 1600

/**
 * "Lines" by the zoom (James, 2 Dec, option B; Figma 552:11666): shows or hides every path line at once, like guides in
 * Keynote or Figma. The lines are only a guide while editing; they are never in the video. L does the same.
 */
export function LinesSwitch() {
  const store = useEditorStoreApi()
  const hidden = useEditor((s) => s.linesHidden)
  const hasPath = useEditor((s) => s.document.paths.length > 0)
  // a one-time tip by the button (James, 3 Dec), the first time a path is on the scene: the way Canva and Figma point at
  // a control once, in place, instead of in a tour. It waits until the editor tips are done; gone on its x, Escape or a toggle. Same look as the editor tips (James, 3 Dec).
  const [tip, setTip] = useState(false)
  useEffect(() => {
    if (!hasPath || !needsLinesTip()) return
    // after a short wait, and never over an editor tip: it waits until the editor tips are done, then shows
    let t = 0
    const tryShow = () => {
      if (!needsLinesTip()) return
      if (document.querySelector('.dm-tour')) {
        t = window.setTimeout(tryShow, 1000)
        return
      }
      linesTipSeen()
      setTip(true)
    }
    t = window.setTimeout(tryShow, LINES_TIP_DELAY_MS)
    return () => window.clearTimeout(t)
  }, [hasPath])
  useEffect(() => {
    if (!tip) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setTip(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tip])
  const toggle = () => {
    setTip(false)
    store.getState().setLinesHidden(!store.getState().linesHidden)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'l' || e.metaKey || e.ctrlKey || e.altKey || e.repeat || typing(e.target)) return
      e.preventDefault()
      setTip(false)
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
      {tip ? null : <Tooltip className="dm-lines__tip" id="dm-tip-lines" text={hidden ? 'Show path lines' : 'Hide path lines'} keys="L" />}
      {tip ? (
        <div className="dm-coach" role="dialog" aria-labelledby="dm-coach-lines-title" aria-describedby="dm-coach-lines-text">
          <div className="dm-coach__words">
            <p id="dm-coach-lines-title" className="dm-coach__title">
              Hide the lines
            </p>
            <p id="dm-coach-lines-text" className="dm-coach__text">
              Press Lines or L to see the scene as it will export.
            </p>
          </div>
          <button type="button" className="dm-tour__close" aria-label="Close this tip" onClick={() => setTip(false)}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M7 7l6 6M13 7l-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
          <span className="dm-coach__pointer" aria-hidden="true" />
        </div>
      ) : null}
    </div>
  )
}
