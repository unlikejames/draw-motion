/**
 * "Right-click it to put it on a path" (James, 2 Dec): shown after Image, Text or Shape adds an object on the spot, until
 * the user has put something on a path once. Remembered in this browser only; blocked storage shows it once per page.
 */
export const TOAST_PUT_ON_PATH = 'Right-click it to put it on a path'

const KEY = 'draw-motion:put-on-path-learned'
let learnedThisPage = false

type Memory = Pick<Storage, 'getItem' | 'setItem'> | null

function safeStorage(): Memory {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

/** True while the user has never put an object on a path. */
export function needsPathHint(storage: Memory = safeStorage()): boolean {
  try {
    if (storage) return storage.getItem(KEY) !== '1'
  } catch {
    // blocked: fall through to this page's memory
  }
  return !learnedThisPage
}

/** The user put an object on a path: the hint has done its job. */
export function learnedPutOnPath(storage: Memory = safeStorage()): void {
  learnedThisPage = true
  try {
    storage?.setItem(KEY, '1')
  } catch {
    // blocked: this page remembers
  }
}
