import { useSyncExternalStore } from 'react'

/** The preview's current time in ms. The canvas writes it every frame; only the On screen bar reads it (it is not store state). */
let now = 0
const listeners = new Set<() => void>()

export function setPlayhead(ms: number): void {
  if (ms === now) return
  now = ms
  listeners.forEach((l) => l())
}

export function usePlayhead(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => now,
  )
}

/** The preview's current time in ms, read once (menus and cards that act on where things are drawn now). */
export function getPlayhead(): number {
  return now
}
