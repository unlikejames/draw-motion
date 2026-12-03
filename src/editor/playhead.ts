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

/** The event that sends the preview back to its start (Play from start): the canvas owns the time, so it listens for it. */
export const PLAY_FROM_START = 'dm-play-from-start'

/** Back to the start and play (the round arrow beside Play, or Home or \\). */
export function playFromStart(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PLAY_FROM_START))
}

/** The keys for Play from start: Home, and \\ (a key every keyboard has, for laptops with no Home key). */
export function isPlayFromStartKey(e: { key: string; metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean }): boolean {
  return !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'Home' || e.key === '\\')
}
