import { useEffect, useState } from 'react'

/** The diamond loader runs alone for this long; after it the status says it is taking a little longer. */
export const SLOW_AFTER_MS = 15_000
export const SLOW_LINE = 'Taking a little longer…'

/** True once `active` has lasted `ms`. It resets when `active` ends. */
export function useSlow(active: boolean, ms: number = SLOW_AFTER_MS): boolean {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    setSlow(false)
    if (!active) return
    const t = setTimeout(() => setSlow(true), ms)
    return () => clearTimeout(t)
  }, [active, ms])
  return slow
}

/** A result shows no earlier than this long after Send (James, 29 Nov): a design that came back fast still gets its 10 seconds. */
export const MIN_LOADING_MS = 10_000
let loadingFloor = MIN_LOADING_MS

/** Tests set the floor to 0 so an instant answer is shown at once; the loading tests set it back to MIN_LOADING_MS. */
export function setLoadingFloor(ms: number): void {
  loadingFloor = ms
}

/**
 * Resolves when the loading has lasted at least the floor since `startedAt` (less `reserveMs`, time the caller will still
 * spend showing steps), or at once when `signal` aborts (Cancel and Stop work at any time).
 */
export function waitForFloor(startedAt: number, signal: AbortSignal, reserveMs = 0): Promise<void> {
  const ms = Math.max(0, loadingFloor - reserveMs - (Date.now() - startedAt))
  if (ms === 0 || signal.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', done)
      resolve()
    }
    const timer = setTimeout(done, ms)
    signal.addEventListener('abort', done)
  })
}
