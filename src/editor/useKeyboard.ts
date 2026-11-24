import { useEffect } from 'react'
import { removeAnchor } from './draw/anchorEdits'
import type { EditorStoreApi } from '../store/editorStore'
import { useEditorStoreApi } from '../store/StoreContext'

export type KeyAction = 'undo' | 'redo' | 'escape' | 'removePoint' | null

export interface KeyInfo {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  /** The element that has focus. */
  target: Pick<Element, 'tagName'> & { type?: string; isContentEditable?: boolean; getAttribute?: (name: string) => string | null }
}

const TEXT_INPUTS = new Set(['text', 'number', 'search', 'email', 'url', 'tel', 'password'])

/** True when the user is typing: shortcuts must leave the key alone. */
export function isTyping(target: KeyInfo['target']): boolean {
  const tag = target.tagName.toUpperCase()
  if (target.isContentEditable || tag === 'TEXTAREA') return true
  return tag === 'INPUT' && TEXT_INPUTS.has((target.type ?? 'text').toLowerCase())
}

/**
 * What a key press means in the editor: Cmd or Ctrl + Z undoes, with Shift it redoes; Escape steps back; Delete and
 * Backspace remove the selected point. No key chooses a tool (James, 2026-11-24). Space and the zoom keys belong to the workspace.
 */
export function keyAction(e: KeyInfo): KeyAction {
  if (isTyping(e.target)) return null
  const mod = e.metaKey || e.ctrlKey
  const key = e.key.toLowerCase()
  if (mod && key === 'z') return e.shiftKey ? 'redo' : 'undo'
  if (mod && key === 'y') return 'redo'
  if (mod) return null
  if (key === 'escape') return 'escape'
  if (key === 'delete' || key === 'backspace') return 'removePoint'
  return null
}

/** True while something is being dragged: a canvas drag (a gesture) or a Motion Stack row. Escape then belongs to the drag. */
export function somethingDragged(store: EditorStoreApi): boolean {
  return store.getState().gestureStart !== null || (typeof document !== 'undefined' && document.querySelector('.dm-stack__list--dragging') !== null)
}

/**
 * Runs a key action. Escape does the first that applies: drop the line being drawn, clear the selected point, turn off the
 * sub-tool, close the toast, unselect the path (not while something is dragged). Returns false when the key had nothing to
 * do (so the browser keeps it).
 */
export function runKeyAction(action: KeyAction, store: EditorStoreApi): boolean {
  const state = store.getState()
  if (action === 'undo') state.undo()
  else if (action === 'redo') state.redo()
  else if (action === 'escape') {
    if (state.draft) state.setDraft(null)
    else if (state.selectedPoint) state.selectPoint(null)
    else if (state.subTool) state.setSubTool(null)
    else if (state.toast) state.dismissToast(state.toast.id)
    else if (state.selectedPathId !== null && !somethingDragged(store)) state.selectPath(null)
    else return false
  } else if (action === 'removePoint') {
    const point = state.selectedPoint
    if (!point) return false
    state.edit(removeAnchor(point.pathId, point.index))
    store.getState().selectPoint(null)
  } else return false
  return true
}

/** Listens for the editor's keyboard shortcuts for as long as the editor is on screen. */
export function useKeyboard(): void {
  const store = useEditorStoreApi()
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : document.body
      const action = keyAction({ key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, target: target as KeyInfo['target'] })
      if (!action) return
      if (runKeyAction(action, store)) e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [store])
}
