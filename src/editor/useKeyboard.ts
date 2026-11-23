import { useEffect } from 'react'
import type { EditorStoreApi } from '../store/editorStore'
import { useEditorStoreApi } from '../store/StoreContext'

export type KeyAction = 'play' | 'undo' | 'redo' | null

export interface KeyInfo {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  /** The element that has focus. */
  target: Pick<Element, 'tagName'> & { type?: string; isContentEditable?: boolean; getAttribute?: (name: string) => string | null }
}

const TEXT_INPUTS = new Set(['text', 'number', 'search', 'email', 'url', 'tel', 'password'])
/** Elements that act on Space by themselves. */
const SPACE_USERS = new Set(['BUTTON', 'A', 'SELECT', 'SUMMARY'])
const SPACE_ROLES = new Set(['button', 'switch', 'radio', 'checkbox', 'slider', 'tab', 'menuitem'])

/** True when the user is typing: shortcuts must leave the key alone. */
export function isTyping(target: KeyInfo['target']): boolean {
  const tag = target.tagName.toUpperCase()
  if (target.isContentEditable || tag === 'TEXTAREA') return true
  return tag === 'INPUT' && TEXT_INPUTS.has((target.type ?? 'text').toLowerCase())
}

/** What a key press means in the editor. Space plays or pauses; Cmd or Ctrl + Z undoes; with Shift it redoes. */
export function keyAction(e: KeyInfo): KeyAction {
  if (isTyping(e.target)) return null
  const mod = e.metaKey || e.ctrlKey
  const key = e.key.toLowerCase()
  if (mod && key === 'z') return e.shiftKey ? 'redo' : 'undo'
  if (mod && key === 'y') return 'redo'
  if (e.key === ' ' && !mod && !e.shiftKey) {
    const tag = e.target.tagName.toUpperCase()
    const role = e.target.getAttribute?.('role') ?? ''
    const type = (e.target.type ?? '').toLowerCase()
    // A focused button, link, list or slider handles Space itself.
    if (SPACE_USERS.has(tag) || SPACE_ROLES.has(role) || (tag === 'INPUT' && type !== '')) return null
    return 'play'
  }
  return null
}

export function runKeyAction(action: KeyAction, store: EditorStoreApi): void {
  const state = store.getState()
  if (action === 'play') state.setPlaying(!state.playing)
  else if (action === 'undo') state.undo()
  else if (action === 'redo') state.redo()
}

/** Listens for the editor's keyboard shortcuts for as long as the editor is on screen. */
export function useKeyboard(): void {
  const store = useEditorStoreApi()
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : document.body
      const action = keyAction({ key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, target: target as KeyInfo['target'] })
      if (!action) return
      e.preventDefault()
      runKeyAction(action, store)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [store])
}
