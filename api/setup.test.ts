import fc from 'fast-check'
import { describe, expect, it, vi } from 'vitest'
import { parseRecipe, PROMPT_MAX, VISITOR_DAILY, ANSWER_MAX_TOKENS } from '../src/ai/recipe'
import {
  DailyCounts,
  GET,
  NOVA_MODEL_ID,
  NOVA_REGION,
  POST,
  dailyCap,
  handleSetup,
  mockProvider,
  mockRecipe,
  mockTexts,
  novaInput,
  parseRequest,
  pickProvider,
  recipeFromText,
  visitorKey,
} from './setup'
import type { Provider, SetupDeps, SetupRequest } from './setup'

const req = (prompt: string, over: Partial<SetupRequest> = {}): SetupRequest => ({ prompt, size: 'reel', hasPhoto: false, ...over })
const DAY = Date.UTC(2026, 9, 31, 12)
const instant: Provider = async (r) => JSON.stringify(mockRecipe(r))
const deps = (over: Partial<SetupDeps> = {}): SetupDeps => ({ counts: new DailyCounts(), now: () => DAY, provider: instant, ...over })

describe('request check (R4.2)', () => {
  it('takes exactly prompt, size and hasPhoto', () => {
    expect(parseRequest({ prompt: ' New sneakers ', size: 'post', hasPhoto: true })).toEqual({ prompt: 'New sneakers', size: 'post', hasPhoto: true })
    expect(parseRequest({ prompt: 'x', size: 'custom', hasPhoto: false })).not.toBeNull()
  })

  it('refuses anything else, including a photo in the body', () => {
    const bad: unknown[] = [
      null,
      [],
      'hi',
      { prompt: '', size: 'reel', hasPhoto: false },
      { prompt: 'x'.repeat(PROMPT_MAX + 1), size: 'reel', hasPhoto: false },
      { prompt: 'x', size: 'square', hasPhoto: false },
      { prompt: 'x', size: 'reel', hasPhoto: 'yes' },
      { prompt: 'x', size: 'reel' },
      { prompt: 'x', size: 'reel', hasPhoto: true, photo: 'data:image/png;base64,AAAA' },
    ]
    for (const b of bad) expect(parseRequest(b), JSON.stringify(b)).toBeNull()
  })
})

describe('mock provider (R4.3): keywords', () => {
  it('picks the template, feel and path from the words', () => {
    expect(mockRecipe(req('A bouncy video for my new sneakers'))).toMatchObject({ template: 'product-reveal', feel: 'bounce' })
    expect(mockRecipe(req('Sneakers 20% off this week'))).toMatchObject({ template: 'price-tag-drop', texts: ['20% off'] })
    expect(mockRecipe(req('Shoes now ₦3,500'))).toMatchObject({ template: 'price-tag-drop', texts: ['₦3,500'] })
    expect(mockRecipe(req('Show off my new app'))).toMatchObject({ template: 'phone-slide-in', path: 'line' })
    expect(mockRecipe(req('Opening for my brand'))).toMatchObject({ template: 'logo-pop' })
    expect(mockRecipe(req('fast product shot'))).toMatchObject({ feel: 'zip' })
    expect(mockRecipe(req('slow calm product shot'))).toMatchObject({ feel: 'glide' })
    expect(mockRecipe(req('product going round in a circle'))).toMatchObject({ path: 'circle' })
    expect(mockRecipe(req('product with a pause in the middle'))).toMatchObject({ pauses: [0.5] })
  })

  it('keeps the chosen size; custom becomes reel in the recipe', () => {
    expect(mockRecipe(req('shoe', { size: 'wide' })).size).toBe('wide')
    expect(mockRecipe(req('shoe', { size: 'custom' })).size).toBe('reel')
  })

  it('takes quoted lines and prices, at most 3 lines of 30', () => {
    expect(mockTexts('Say "Back in stock" and $20')).toEqual(['Back in stock', '$20'])
    expect(mockTexts('"a" "b" "c" "d"')).toHaveLength(3)
    expect(mockTexts(`"${'x'.repeat(50)}"`)[0]).toHaveLength(30)
  })

  it('[PBT] every prompt gives a valid recipe', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: PROMPT_MAX }), fc.constantFrom('reel', 'post', 'wide', 'custom' as const), fc.boolean(), (prompt, size, hasPhoto) => {
        expect(parseRecipe(mockRecipe({ prompt, size, hasPhoto }))).not.toBeNull()
      }),
    )
  })

  it('waits a short fake delay before answering', async () => {
    const sleep = vi.fn(async () => {})
    const text = await mockProvider(sleep)(req('shoe'))
    expect(sleep).toHaveBeenCalledWith(900)
    expect(recipeFromText(text)).not.toBeNull()
  })
})

describe('limits (R5.3)', () => {
  it('5 set-ups per visitor a day, then the visitor limit', async () => {
    const d = deps()
    for (let i = 0; i < VISITOR_DAILY; i++) expect((await handleSetup(req('shoe'), 'v:a', {}, d)).status).toBe(200)
    expect(await handleSetup(req('shoe'), 'v:a', {}, d)).toEqual({ status: 429, body: { error: 'limit', scope: 'visitor' } })
    expect((await handleSetup(req('shoe'), 'v:b', {}, d)).status).toBe(200)
  })

  it('a new day starts the counts again', () => {
    const c = new DailyCounts()
    for (let i = 0; i < VISITOR_DAILY; i++) c.take('a', DAY, null)
    expect(c.take('a', DAY, null)).toBe('visitor')
    expect(c.take('a', DAY + 24 * 3600 * 1000, null)).toBe('ok')
  })

  it('the global cap comes from SETUP_DAILY_CAP', async () => {
    const d = deps()
    const env = { SETUP_DAILY_CAP: '2' }
    expect((await handleSetup(req('x'), 'v:1', env, d)).status).toBe(200)
    expect((await handleSetup(req('x'), 'v:2', env, d)).status).toBe(200)
    expect(await handleSetup(req('x'), 'v:3', env, d)).toEqual({ status: 429, body: { error: 'limit', scope: 'everyone' } })
    expect(dailyCap({})).toBeNull()
    expect(dailyCap({ SETUP_DAILY_CAP: 'lots' })).toBeNull()
    expect(dailyCap({ SETUP_DAILY_CAP: ' 100 ' })).toBe(100)
  })

  it('a bad request is not counted', async () => {
    const d = deps()
    for (let i = 0; i < 10; i++) await handleSetup({ prompt: '' }, 'v:a', {}, d)
    expect((await handleSetup(req('shoe'), 'v:a', {}, d)).status).toBe(200)
  })
})

describe('provider answers are checked again (R3.2, R4.4)', () => {
  it('invalid JSON or a bad recipe is a 502', async () => {
    expect(await handleSetup(req('x'), 'v:a', {}, deps({ provider: async () => 'Sure! Here you go' }))).toEqual({ status: 502, body: { error: 'invalid' } })
    expect((await handleSetup(req('x'), 'v:a', {}, deps({ provider: async () => '{"size":"huge"}' }))).status).toBe(502)
  })

  it('a fenced JSON answer is read', () => {
    const r = mockRecipe(req('shoe'))
    expect(recipeFromText('```json\n' + JSON.stringify(r) + '\n```')).toEqual(r)
  })

  it('a provider error is a 500, a slow one a 504', async () => {
    expect((await handleSetup(req('x'), 'v:a', {}, deps({ provider: async () => Promise.reject(new Error('down')) }))).status).toBe(500)
    const slow: Provider = () => new Promise(() => {})
    expect(await handleSetup(req('x'), 'v:a', {}, deps({ provider: slow, timeoutMs: 5 }))).toEqual({ status: 504, body: { error: 'timeout' } })
  })
})

describe('provider switch and Nova spot (R4.4, R4.5)', () => {
  it('mock unless SETUP_PROVIDER=nova', async () => {
    const sleep = async () => {}
    expect(recipeFromText(await pickProvider({}, sleep)(req('shoe')))).not.toBeNull()
    await expect(pickProvider({ SETUP_PROVIDER: 'nova' }, sleep)(req('shoe'))).rejects.toThrow(/REAL PROVIDER SPOT/)
  })

  it('Nova 2 Lite in eu-north-1, answer capped', () => {
    expect(NOVA_REGION).toBe('eu-north-1')
    expect(NOVA_MODEL_ID).toBe('eu.amazon.nova-2-lite-v1:0')
    const input = novaInput(req('shoe'))
    expect(input.modelId).toBe(NOVA_MODEL_ID)
    expect(input.inferenceConfig.maxTokens).toBe(ANSWER_MAX_TOKENS)
  })
})

describe('HTTP entry', () => {
  it('visitor key: own id, then address', () => {
    expect(visitorKey(new Headers({ 'x-dm-visitor': 'abcdef12-3456' }))).toBe('v:abcdef12-3456')
    expect(visitorKey(new Headers({ 'x-dm-visitor': 'bad id!', 'x-forwarded-for': '1.2.3.4, 5.6.7.8' }))).toBe('ip:1.2.3.4')
    expect(visitorKey(new Headers())).toBe('unknown')
  })

  it('POST answers JSON; bad JSON is 400; GET is 405', async () => {
    vi.useFakeTimers()
    try {
      const pending = POST(new Request('http://x/api/setup', { method: 'POST', body: JSON.stringify(req('bouncy shoe')), headers: { 'x-dm-visitor': 'test-visitor-1' } }))
      await vi.advanceTimersByTimeAsync(1000)
      const res = await pending
      expect(res.status).toBe(200)
      expect(((await res.json()) as { recipe: { feel: string } }).recipe.feel).toBe('bounce')
    } finally {
      vi.useRealTimers()
    }
    expect((await POST(new Request('http://x/api/setup', { method: 'POST', body: '{nope' }))).status).toBe(400)
    expect((await POST(new Request('http://x/api/setup', { method: 'POST', body: 'x'.repeat(3000) }))).status).toBe(413)
    expect(GET().status).toBe(405)
  })
})
