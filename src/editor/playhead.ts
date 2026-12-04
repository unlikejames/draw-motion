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

/** Calls `listener` whenever the time changes (for a style that follows the time without a React render). Returns the unsubscribe. */
export function subscribePlayhead(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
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

/** The event that moves the preview to a moment (detail: { ms, pause }): the canvas owns the time, so it listens for it. */
export const SEEK = 'dm-seek'

/** Moves the preview to `ms`; with `pause` it also stops playing (dragging the line above the scene). */
export function seekTo(ms: number, pause = false): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(SEEK, { detail: { ms, pause } }))
}
