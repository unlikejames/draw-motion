import { useEffect } from 'react'
import type { EditorStoreApi } from '../store/editorStore'
import { useEditorStoreApi } from '../store/StoreContext'
import { removePause, removePaths } from '../store/documentEdits'
import { nudgeObject, objectKeyFor } from './draw/objectKeys'
import type { ObjectKey } from './draw/objectKeys'
import { groupSelection, isOnTheSpot, ungroupSelection } from './objectActions'
import { childFocus, setChildFocus } from './groupFocus'
import { forgetWaitingObject } from './objectActions'

export type KeyAction = 'undo' | 'redo' | 'escape' | 'toolMove' | 'toolDraw' | 'delete' | 'selectAll' | 'group' | 'ungroup' | 'enterGroup' | 'exitGroup' | ObjectKey | null

export interface KeyInfo {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey?: boolean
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
 * What a key press means in the editor: Cmd or Ctrl + Z undoes, with Shift it redoes; Escape steps back; Delete or Backspace
 * removes what is selected; Cmd or Ctrl + A selects every path (James, 2026-11-25). None of them while typing in a field. V picks Move and P picks "Draw a path" (James, 2026-11-25; the letters show on the tool rows). Space and the zoom keys belong to the workspace.
 */
export function keyAction(e: KeyInfo): KeyAction {
  if (isTyping(e.target)) return null
  const mod = e.metaKey || e.ctrlKey
  const key = e.key.toLowerCase()
  if (mod && key === 'z') return e.shiftKey ? 'redo' : 'undo'
  if (mod && key === 'y') return 'redo'
  if (mod && key === 'a' && !e.shiftKey) return 'selectAll'
  // ⌘G groups the selected objects, ⇧⌘G ungroups (James, 2026-12-02)
  if (mod && key === 'g' && !e.altKey) return e.shiftKey ? 'ungroup' : 'group'
  if (mod) return null
  if (key === 'escape') return 'escape'
  // Enter goes into the selected group, Shift+Enter back out (Figma)
  if (key === 'enter' && !['BUTTON', 'A', 'SELECT'].includes((e.target?.tagName ?? '').toUpperCase())) return e.shiftKey ? 'exitGroup' : 'enterGroup'
  if (key === 'delete' || key === 'backspace') return 'delete'
  // + - [ ] size and turn the selected object (R4.8); Shift is needed for + on most keyboards
  const objectKey = objectKeyFor({ key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey })
  if (objectKey) return objectKey
  if (e.shiftKey) return null
  if (key === 'v') return 'toolMove'
  if (key === 'p') return 'toolDraw'
  return null
}

/** True while something is being dragged: a canvas drag (a gesture) or a Motion Stack row. Escape then belongs to the drag. */
export function somethingDragged(store: EditorStoreApi): boolean {
  return store.getState().gestureStart !== null || (typeof document !== 'undefined' && document.querySelector('.dm-stack__list--dragging') !== null)
}

/**
 * Runs a key action. Escape does the first that applies: drop the line being drawn, close the pause point popover, turn off the
 * sub-tool, close the toast, go from an object back to its path, unselect the path (not while something is dragged). Returns false when the key had nothing to
 * do (so the browser keeps it).
 */
export function runKeyAction(action: KeyAction, store: EditorStoreApi): boolean {
  const state = store.getState()
  if (action === 'undo') state.undo()
  else if (action === 'redo') state.redo()
  else if (action === 'escape') {
    if (state.tool === 'freehand') forgetWaitingObject()
    if (state.draft) state.setDraft(null)
    else if (state.selectedPause) state.selectPause(null)
    else if (state.subTool) state.setSubTool(null)
    else if (state.toast) state.dismissToast(state.toast.id)
    else if (childFocus() && childFocus()?.groupId === state.selectedObjectId) setChildFocus(null)
    else if (state.selectedObjectId !== null && !somethingDragged(store)) {
      // an object on the spot has no path to go back to: back to the scene
      if (isOnTheSpot(store, state.selectedObjectId)) state.selectPath(null)
      else state.selectObject(null)
    }
    else if (state.selectedPathIds.length > 0 && !somethingDragged(store)) state.selectPath(null)
    else return false
  } else if (action === 'delete') {
    if (somethingDragged(store)) return false
    if (state.selectedPause) {
      state.edit(removePause(state.selectedPause.pathId, state.selectedPause.index))
      state.selectPause(null)
    } else if (state.selectedObjectId !== null) {
      const spot = isOnTheSpot(store, state.selectedObjectId)
      state.removeObject(state.selectedObjectId)
      if (spot) store.getState().selectPath(null)
    } else if (state.selectedPathIds.length > 0) {
      state.edit(removePaths(state.selectedPathIds))
      state.selectPath(null)
    } else return false
  } else if (action === 'bigger' || action === 'smaller' || action === 'turnLeft' || action === 'turnRight') {
    if (state.selectedObjectId === null || somethingDragged(store)) return false
    state.edit(nudgeObject(state.selectedObjectId, action))
  } else if (action === 'enterGroup' || action === 'exitGroup') {
    const group = state.document.objects.find((o) => o.id === state.selectedObjectId)
    if (!group || group.kind !== 'group') return false
    if (action === 'exitGroup') {
      if (!childFocus()) return false
      setChildFocus(null)
    } else {
      const first = group.children[group.children.length - 1]
      if (!first || childFocus()?.groupId === group.id) return false
      setChildFocus({ groupId: group.id, childId: first.id })
    }
  } else if (action === 'group' || action === 'ungroup') {
    if (somethingDragged(store)) return false
    return action === 'group' ? groupSelection(store) : ungroupSelection(store)
  } else if (action === 'selectAll') {
    if (somethingDragged(store)) return false
    state.selectAllPaths()
  } else if (action === 'toolMove' || action === 'toolDraw') {
    if (somethingDragged(store)) return false
    state.setTool(action === 'toolMove' ? 'move' : 'freehand')
  } else return false
  return true
}

/** Listens for the editor's keyboard shortcuts for as long as the editor is on screen. */
export function useKeyboard(): void {
  const store = useEditorStoreApi()
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : document.body
      const action = keyAction({ key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, target: target as KeyInfo['target'] })
      if (!action) return
      if (runKeyAction(action, store)) e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [store])
}
