import { useSyncExternalStore } from 'react'

/**
 * Whether the active scene counts as selected (James, 2026-12-02): a click on the workspace outside every scene leaves no
 * scene selected (no purple ring, no Scene card); a click on a scene, or anything in it, selects it again. View state only.
 */
let focused = true
const listeners = new Set<() => void>()

export function setSceneFocused(next: boolean): void {
  if (next === focused) return
  focused = next
  listeners.forEach((l) => l())
}

export function isSceneFocused(): boolean {
  return focused
}

export function useSceneFocused(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => focused,
    () => true,
  )
}
