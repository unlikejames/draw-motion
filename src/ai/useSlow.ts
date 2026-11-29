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
