import { describe, expect, it, vi } from 'vitest'
import { LINES, lineFor, requestSetup, visitorId } from './setupClient'
import type { Recipe } from './recipe'

const recipe: Recipe = { size: 'reel', template: 'price-tag-drop', path: 'line', feel: 'bounce', pauses: [], texts: ['20% off'] }
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const ask = { prompt: 'Sneakers 20% off', size: 'reel' as const, hasPhoto: true }

/** A fetch that only settles when aborted. */
const hanging: typeof fetch = (_url, init) =>
  new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))

describe('requestSetup (R3.4, R5.4)', () => {
  it('returns the recipe, after checking it again', async () => {
    const fetchFn = vi.fn(async () => answer(200, { recipe }))
    expect(await requestSetup(ask, { fetchFn, visitor: 'visitor-1' })).toEqual({ kind: 'recipe', recipe })
    const bad = vi.fn(async () => answer(200, { recipe: { ...recipe, feel: 'wobble' } }))
    expect(await requestSetup(ask, { fetchFn: bad, visitor: 'visitor-1' })).toEqual({ kind: 'error', line: LINES.failed })
  })

  it('sends only the prompt, size and photo flag, never the photo', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => answer(200, { recipe }))
    await requestSetup({ ...ask, photo: new Blob(['img']) } as typeof ask, { fetchFn, visitor: 'visitor-1' })
    const [url, init] = fetchFn.mock.calls[0] ?? []
    expect(url).toBe('/api/setup')
    expect(JSON.parse(String(init?.body))).toEqual({ prompt: 'Sneakers 20% off', size: 'reel', hasPhoto: true })
    expect((init?.headers as Record<string, string>)['x-dm-visitor']).toBe('visitor-1')
  })

  it('limits, server errors and network errors give kind lines', async () => {
    const run = (res: Response | Error) => requestSetup(ask, { visitor: 'visitor-1', fetchFn: async () => (res instanceof Error ? Promise.reject(res) : res) })
    expect(await run(answer(429, { error: 'limit', scope: 'visitor' }))).toEqual({ kind: 'error', line: LINES.visitor })
    expect(await run(answer(429, { error: 'limit', scope: 'everyone' }))).toEqual({ kind: 'error', line: LINES.everyone })
    expect(await run(answer(502, { error: 'invalid' }))).toEqual({ kind: 'error', line: LINES.failed })
    expect(await run(answer(504, { error: 'timeout' }))).toEqual({ kind: 'error', line: LINES.timeout })
    expect(await run(new Response('oops', { status: 500 }))).toEqual({ kind: 'error', line: LINES.failed })
    expect(await run(new TypeError('offline'))).toEqual({ kind: 'error', line: LINES.failed })
    expect(lineFor(429, null)).toBe(LINES.visitor)
  })

  it('gives up after the timeout', async () => {
    expect(await requestSetup(ask, { fetchFn: hanging, timeoutMs: 5, visitor: 'visitor-1' })).toEqual({ kind: 'error', line: LINES.timeout })
  })

  it('stop cancels the request', async () => {
    const ctrl = new AbortController()
    const pending = requestSetup(ask, { fetchFn: hanging, signal: ctrl.signal, visitor: 'visitor-1' })
    ctrl.abort()
    expect(await pending).toEqual({ kind: 'stopped' })
  })

  it('an empty or too long prompt is not sent', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    expect((await requestSetup({ ...ask, prompt: '   ' }, { fetchFn })).kind).toBe('error')
    expect((await requestSetup({ ...ask, prompt: 'x'.repeat(201) }, { fetchFn })).kind).toBe('error')
    expect(fetchFn).not.toHaveBeenCalled()
  })
})

describe('visitorId', () => {
  it('keeps one random id in the browser', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    const id = visitorId(storage)
    expect(id).toMatch(/^[\w-]{8,64}$/)
    expect(visitorId(storage)).toBe(id)
  })
})
