import { useEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { TOAST_OUTSIDE, TOAST_SHIFT } from '../Toasts'
import { extendDraft, finishDraft, startDraft } from '../tools/freehandTool'
import { takeWaitingObject } from '../objectActions'
import { MoveLayer } from './MoveLayer'
import { screenToScene } from './view'
import type { View } from './view'

const SHIFT_HINT_KEY = 'dm.hint.shift'
let shiftHintShownThisPage = false

/** True the first time ever (remembered in this browser), so the Shift hint shows once. Nothing leaves the browser. */
export function takeFirstDrawing(storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage()): boolean {
  try {
    if (storage) {
      if (storage.getItem(SHIFT_HINT_KEY) === '1') return false
      storage.setItem(SHIFT_HINT_KEY, '1')
      return true
    }
  } catch {
    // storage full or blocked: fall back to once per page load
  }
  if (shiftHintShownThisPage) return false
  shiftHintShownThisPage = true
  return true
}

function safeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

/**
 * The layer that catches the pointer for the drawing tools, over the whole workspace (so a drag that starts outside the scene
 * can say so). Every position goes through `screenToScene`, so drawing is right at any zoom and pan. Space and the middle
 * button still pan: those presses are left to the workspace.
 */
export function DrawLayer({ view, spaceDown, getTime }: { view: View; spaceDown: boolean; getTime?: () => number }) {
  const tool = useEditor((s) => s.tool)
  return tool === 'freehand' ? <FreehandLayer view={view} spaceDown={spaceDown} /> : <MoveLayer view={view} spaceDown={spaceDown} getTime={getTime} />
}

/** Freehand: drag inside the scene to draw. */
function FreehandLayer({ view, spaceDown }: { view: View; spaceDown: boolean }) {
  const store = useEditorStoreApi()
  const drawing = useRef(false)
  const viewRef = useRef(view)
  viewRef.current = view

  // Shift pressed or let go during a drag switches between the drawn line and a straight line at once.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Shift' || !drawing.current) return
      const draft = store.getState().draft
      if (draft && draft.straight !== (e.type === 'keydown')) store.getState().setDraft({ ...draft, straight: e.type === 'keydown' })
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
    }
  }, [store])

  const toScene = (e: ReactPointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    return screenToScene(viewRef.current, { x: e.clientX - box.left, y: e.clientY - box.top })
  }

  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0 || spaceDown) return
    e.stopPropagation()
    const state = store.getState()
    const draft = startDraft(toScene(e), state.document)
    if (!draft) {
      state.showToast('error', TOAST_OUTSIDE)
      return
    }
    drawing.current = true
    e.currentTarget.setPointerCapture?.(e.pointerId)
    state.setDraft({ ...draft, straight: e.shiftKey })
    if (takeFirstDrawing()) state.showToast('hint', TOAST_SHIFT)
  }

  const onPointerMove = (e: ReactPointerEvent) => {
    if (!drawing.current) return
    const state = store.getState()
    if (!state.draft) return
    const next = extendDraft(state.draft, toScene(e), e.shiftKey, viewRef.current.scale, state.document)
    if (next !== state.draft) state.setDraft(next)
  }

  const finish = (e: ReactPointerEvent, keep: boolean) => {
    if (!drawing.current) return
    drawing.current = false
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    const state = store.getState()
    const draft = state.draft
    state.setDraft(null)
    if (!keep || !draft) return
    const path = finishDraft(draft, viewRef.current.scale, state.document)
    if (path) {
      state.addFinishedPath(path)
      takeWaitingObject(store, path.id)
    }
  }

  return (
    <div
      className="dm-drawlayer dm-drawlayer--freehand"
      data-testid="draw-surface"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => finish(e, true)}
      onPointerCancel={(e) => finish(e, false)}
      onClick={(e) => e.stopPropagation()}
    />
  )
}
