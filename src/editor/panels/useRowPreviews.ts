import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { RefObject } from 'react'
import { PREVIEW_BATCH, PREVIEW_SETTLE_MS } from '../fonts/fonts'
import type { FontFamily, FontPreviews } from '../fonts/fonts'

/**
 * Loads the look of the "All fonts" rows in view (James, 2026-11-26). An IntersectionObserver on the menu's scroll box
 * watches every row marked `data-font-row`. A row that stays in view for PREVIEW_SETTLE_MS joins the next batch; rows that
 * were scrolled past before that are skipped. Batches hold up to 10 names. Without IntersectionObserver nothing loads and every
 * row stays in Inter. Returns the previews' version, so the rows draw again when a batch arrives.
 */
export function useRowPreviews(previews: FontPreviews, scrollRef: RefObject<HTMLElement>, rows: readonly FontFamily[]): number {
  const version = useSyncExternalStore(previews.subscribe, previews.version)
  const inView = useRef(new Map<string, FontFamily>())
  const byName = useRef(new Map<string, FontFamily>())
  byName.current = new Map(rows.map((r) => [r[0], r]))

  useEffect(() => {
    const root = scrollRef.current
    if (!root || typeof IntersectionObserver === 'undefined') return
    let timer: ReturnType<typeof setTimeout> | undefined
    const flush = () => {
      const waiting = [...inView.current.values()].filter(([name]) => !previews.wasAsked(name))
      for (let i = 0; i < waiting.length; i += PREVIEW_BATCH) void previews.loadBatch(waiting.slice(i, i + PREVIEW_BATCH))
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const name = (entry.target as HTMLElement).dataset.fontRow
          const row = name ? byName.current.get(name) : undefined
          if (!name || !row) continue
          if (entry.isIntersecting) inView.current.set(name, row)
          else inView.current.delete(name)
        }
        if (timer) clearTimeout(timer)
        timer = setTimeout(flush, PREVIEW_SETTLE_MS)
      },
      { root },
    )
    root.querySelectorAll<HTMLElement>('[data-font-row]').forEach((el) => observer.observe(el))
    return () => {
      if (timer) clearTimeout(timer)
      observer.disconnect()
      inView.current.clear()
    }
  }, [previews, scrollRef, rows])

  return version
}
