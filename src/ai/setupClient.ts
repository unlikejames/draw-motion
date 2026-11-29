/**
 * The browser side of "Describe it" (Spec 5, R3.4, R5.4): asks `/api/setup` for a motion plan and turns every failure into a
 * kind line. Only the prompt, the size and a "has a photo" flag are sent; the photo itself never leaves the browser.
 */
import { TIMEOUT_MS, cleanPrompt } from './limits'
import { parsePlan } from './plan'
import type { Plan } from './plan'

export type SetupSize = 'reel' | 'post' | 'wide' | 'custom'

/** The one line for a slow or failed set-up; it comes with a Try again button. Never a status code or a technical word. */
export const TRY_AGAIN_LINE = 'That took too long. Try again'

export const LINES = {
  timeout: TRY_AGAIN_LINE,
  visitor: "That's 5 set-ups for today. You can still start from a template below.",
  everyone: 'Lots of people are setting up posts right now. Pick a template below, or try again tomorrow.',
  failed: "I couldn't set that up. Try different words, or pick a template below.",
  /** A server or network failure, or an answer that could not be used: the same words as a timeout, and Try again. */
  retry: TRY_AGAIN_LINE,
} as const

/** `retry`: the same ask may work next time, so the line comes with a Try again button. */
export type SetupResult = { kind: 'plan'; plan: Plan } | { kind: 'error'; line: string; retry?: boolean } | { kind: 'stopped' }

export interface SetupAsk {
  prompt: string
  size: SetupSize
  hasPhoto: boolean
  /** Edit with AI: the current version as words or its plan (never a picture); the prompt is then a change to it. */
  context?: string
}

export interface SetupOptions {
  /** Stop: aborting it gives `{ kind: 'stopped' }`. */
  signal?: AbortSignal
  fetchFn?: typeof fetch
  timeoutMs?: number
  visitor?: string
}

const VISITOR_KEY = 'dm-visitor'

/** A random id kept in this browser, so the daily limit counts this visitor (not a login, nothing personal). */
export function visitorId(storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): string {
  const saved = storage?.getItem(VISITOR_KEY)
  if (saved && /^[\w-]{8,64}$/.test(saved)) return saved
  const id = crypto.randomUUID()
  try {
    storage?.setItem(VISITOR_KEY, id)
  } catch {
    // private mode: a new id each time is fine
  }
  return id
}

/** The line for an error answer from the server. */
export function lineFor(status: number, body: unknown): string {
  if (status === 429 && typeof body === 'object' && body !== null && (body as { scope?: unknown }).scope === 'everyone') return LINES.everyone
  if (status === 429) return LINES.visitor
  return LINES.retry
}

/** True when the line is one that Try again can help with (not the daily limits). */
export const canRetry = (line: string): boolean => line === TRY_AGAIN_LINE

export async function requestSetup(ask: SetupAsk, opts: SetupOptions = {}): Promise<SetupResult> {
  const prompt = cleanPrompt(ask.prompt)
  if (prompt === null) return { kind: 'error', line: LINES.failed }
  const fetchFn = opts.fetchFn ?? fetch
  const ctrl = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    ctrl.abort()
  }, opts.timeoutMs ?? TIMEOUT_MS)
  const stop = () => ctrl.abort()
  if (opts.signal?.aborted) ctrl.abort()
  opts.signal?.addEventListener('abort', stop)
  try {
    // exactly these fields (the context only when there is one), so a photo can never be sent by mistake
    const body = JSON.stringify({ prompt, size: ask.size, hasPhoto: ask.hasPhoto === true, ...(ask.context ? { context: ask.context } : {}) })
    const res = await fetchFn('/api/setup', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dm-visitor': opts.visitor ?? visitorId() },
      body,
      signal: ctrl.signal,
    })
    const data: unknown = await res.json().catch(() => null)
    if (!res.ok) {
      const line = lineFor(res.status, data)
      return canRetry(line) ? { kind: 'error', line, retry: true } : { kind: 'error', line }
    }
    const plan = parsePlan(typeof data === 'object' && data !== null ? (data as { plan?: unknown }).plan : null)
    return plan ? { kind: 'plan', plan } : { kind: 'error', line: LINES.retry, retry: true }
  } catch {
    if (timedOut) return { kind: 'error', line: LINES.timeout, retry: true }
    if (opts.signal?.aborted) return { kind: 'stopped' }
    return { kind: 'error', line: LINES.retry, retry: true }
  } finally {
    clearTimeout(timer)
    opts.signal?.removeEventListener('abort', stop)
  }
}
