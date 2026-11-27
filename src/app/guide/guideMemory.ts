/**
 * Which guides someone has already seen (James, 2026-11-27): the intro guide on the start screen and the step tour in the
 * editor each run once. Kept in the browser only (localStorage); a blocked or broken storage counts as not seen, and the
 * guide just shows again next time.
 */
export type GuideId = 'intro' | 'tour'

export const GUIDE_KEY: Record<GuideId, string> = {
  intro: 'draw-motion:intro-guide-seen',
  tour: 'draw-motion:editor-tour-seen',
}

export type GuideMemory = Pick<Storage, 'getItem' | 'setItem'>

/** The browser's storage, or null when there is none (or it is blocked). */
export function browserMemory(): GuideMemory | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function hasSeen(id: GuideId, memory: GuideMemory | null = browserMemory()): boolean {
  try {
    return memory?.getItem(GUIDE_KEY[id]) === '1'
  } catch {
    return false
  }
}

export function markSeen(id: GuideId, memory: GuideMemory | null = browserMemory()): void {
  try {
    memory?.setItem(GUIDE_KEY[id], '1')
  } catch {
    // private mode or full storage: it shows again next time
  }
}

/** In development, `?guide=1` always shows the guides and `?guide=0` never does (the visual check). Null otherwise. */
export function devGuideOverride(search: string = typeof window === 'undefined' ? '' : window.location.search): boolean | null {
  if (!import.meta.env.DEV) return null
  const v = new URLSearchParams(search).get('guide')
  return v === '1' ? true : v === '0' ? false : null
}
