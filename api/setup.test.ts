import fc from 'fast-check'
import { describe, expect, it, vi } from 'vitest'
import { parseRecipe, PROMPT_MAX, VISITOR_DAILY, ANSWER_MAX_TOKENS } from '../src/ai/recipe'
// (the Gemini key in these tests is the stand-in 'test-key'; real keys live only in the host's environment)
import {
  DailyCounts,
  GEMINI_URL,
  GET,
  NOVA_MODEL_ID,
  NOVA_REGION,
  POST,
  RECIPE_SCHEMA,
  SYSTEM_PROMPT,
  dailyCap,
  geminiProvider,
  geminiText,
  handleSetup,
  providerName,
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
    expect(mockRecipe(req('Shoes now $35'))).toMatchObject({ template: 'price-tag-drop', texts: ['$35'] })
    // any currency sign still counts as a price
    expect(mockRecipe(req('Shoes now €30'))).toMatchObject({ template: 'price-tag-drop', texts: ['€30'] })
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

describe('provider choice from env (R4.4, R4.5)', () => {
  it('SETUP_PROVIDER wins; unset: Gemini with a key, the mock without', () => {
    expect(providerName({})).toBe('mock')
    expect(providerName({ GEMINI_API_KEY: '  ' })).toBe('mock')
    expect(providerName({ GEMINI_API_KEY: 'test-key' })).toBe('gemini')
    expect(providerName({ GEMINI_API_KEY: 'test-key', SETUP_PROVIDER: 'mock' })).toBe('mock')
    expect(providerName({ GEMINI_API_KEY: 'test-key', SETUP_PROVIDER: 'Nova' })).toBe('nova')
    expect(providerName({ SETUP_PROVIDER: 'gemini' })).toBe('gemini')
    expect(providerName({ SETUP_PROVIDER: 'something-else' })).toBe('mock')
  })

  it('each name gets its provider; Gemini with no key fails kindly (500), never calls out', async () => {
    const sleep = async () => {}
    const fetchFn = vi.fn<typeof fetch>()
    expect(recipeFromText(await pickProvider({}, sleep, fetchFn)(req('shoe')))).not.toBeNull()
    await expect(pickProvider({ SETUP_PROVIDER: 'nova' }, sleep, fetchFn)(req('shoe'))).rejects.toThrow(/SECOND OPTION|REAL PROVIDER SPOT|not switched on/)
    expect((await handleSetup(req('x'), 'v:a', {}, deps({ provider: pickProvider({ SETUP_PROVIDER: 'gemini' }, sleep, fetchFn) }))).status).toBe(500)
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('Nova 2 Lite in eu-north-1, answer capped', () => {
    expect(NOVA_REGION).toBe('eu-north-1')
    expect(NOVA_MODEL_ID).toBe('eu.amazon.nova-2-lite-v1:0')
    const input = novaInput(req('shoe'))
    expect(input.modelId).toBe(NOVA_MODEL_ID)
    expect(input.inferenceConfig.maxTokens).toBe(ANSWER_MAX_TOKENS)
  })
})

describe('Gemini provider (live; fetch is mocked, the key is a stand-in)', () => {
  const KEY = 'test-key'
  const good = mockRecipe(req('Burgers, $12 each'))
  const geminiAnswer = (text: string, status = 200) =>
    new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text }] } }] }), { status, headers: { 'content-type': 'application/json' } })
  const withFetch = (fetchFn: typeof fetch, timeoutMs?: number) => deps({ provider: geminiProvider(KEY, fetchFn), timeoutMs })

  it('asks gemini-3.5-flash-lite with the key in a header, JSON with the recipe schema, minimal thinking, 400 tokens', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => geminiAnswer(JSON.stringify(good)))
    const answer = await handleSetup(req('Burgers, $12 each', { hasPhoto: true }), 'v:a', {}, withFetch(fetchFn))
    expect(answer).toEqual({ status: 200, body: { recipe: good } })
    const [url, init] = fetchFn.mock.calls[0] ?? []
    expect(url).toBe(GEMINI_URL)
    expect(String(url)).toContain('gemini-3.5-flash-lite:generateContent')
    expect(String(url)).not.toContain(KEY)
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY)
    const body = JSON.parse(String(init?.body))
    expect(body.generationConfig).toEqual({
      responseMimeType: 'application/json',
      responseJsonSchema: RECIPE_SCHEMA,
      maxOutputTokens: ANSWER_MAX_TOKENS,
      thinkingConfig: { thinkingLevel: 'minimal' },
    })
    expect(body.generationConfig).not.toHaveProperty('temperature')
    // only the prompt, the size and the photo flag go out, never a photo
    expect(JSON.parse(body.contents[0].parts[0].text)).toEqual({ prompt: 'Burgers, $12 each', size: 'reel', hasPhoto: true })
    expect(body.systemInstruction.parts[0].text).toBe(SYSTEM_PROMPT)
  })

  it('bad JSON or a recipe that breaks the rules is a 502', async () => {
    expect(await handleSetup(req('x'), 'v:a', {}, withFetch(async () => geminiAnswer('{"size": "reel",')))).toEqual({ status: 502, body: { error: 'invalid' } })
    expect((await handleSetup(req('x'), 'v:a', {}, withFetch(async () => geminiAnswer(JSON.stringify({ ...good, texts: ['x'.repeat(31)] }))))).status).toBe(502)
    expect((await handleSetup(req('x'), 'v:a', {}, withFetch(async () => new Response('{}', { status: 200 })))).status).toBe(502)
  })

  it('a slow answer is a 504 and the call is aborted', async () => {
    const signals: AbortSignal[] = []
    const slow: typeof fetch = (_u, init) => {
      if (init?.signal) signals.push(init.signal)
      return new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))
    }
    expect(await handleSetup(req('x'), 'v:a', {}, withFetch(slow, 5))).toEqual({ status: 504, body: { error: 'timeout' } })
    expect(signals[0]?.aborted).toBe(true)
  })

  it('a 429 from Gemini gives the "lots of people" limit; other errors a 500; no key text in either', async () => {
    const busy = await handleSetup(req('x'), 'v:a', {}, withFetch(async () => new Response('{"error":{"code":429}}', { status: 429 })))
    expect(busy).toEqual({ status: 429, body: { error: 'limit', scope: 'everyone' } })
    const down = await handleSetup(req('x'), 'v:a', {}, withFetch(async () => new Response('oops', { status: 503 })))
    expect(down).toEqual({ status: 500, body: { error: 'failed' } })
    expect(JSON.stringify([busy, down])).not.toContain(KEY)
  })

  it('reads every text part, skipping thoughts', () => {
    expect(geminiText({ candidates: [{ content: { parts: [{ text: 'a', thought: true }, { text: '{"x"' }, { text: ':1}' }] } }] })).toBe('{"x":1}')
    expect(geminiText(null)).toBe('')
    expect(geminiText({ candidates: [] })).toBe('')
  })

  it('the instructions describe each template and carry the burger example', () => {
    expect(SYSTEM_PROMPT).toMatch(/phone-slide-in = ONLY apps, websites or phone screens/)
    expect(SYSTEM_PROMPT).toMatch(/price-tag-drop = any post with a price, discount or offer/)
    expect(SYSTEM_PROMPT).toContain('"Burgers, $12 each"')
    expect(SYSTEM_PROMPT).toContain('"texts":["Burgers","$12 each","Order now"]')
    // dollars and things everyone knows (James, 28 Nov): no local currency or dishes in the instructions
    expect((SYSTEM_PROMPT.match(/\p{Sc}/gu) ?? []).every((c) => c === '$')).toBe(true)
    expect(SYSTEM_PROMPT.indexOf('$')).toBeLessThan(SYSTEM_PROMPT.indexOf('%'))
    expect(SYSTEM_PROMPT).toMatch(/No hashtags, no emojis/)
    // every example in it is itself a valid recipe
    const examples = SYSTEM_PROMPT.split('\n').filter((l) => l.startsWith('{'))
    expect(examples).toHaveLength(3)
    for (const e of examples) expect(parseRecipe(JSON.parse(e))).not.toBeNull()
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
    // the mock answers here, whatever the machine running the tests has set
    vi.stubEnv('GEMINI_API_KEY', '')
    vi.stubEnv('SETUP_PROVIDER', 'mock')
    try {
      const pending = POST(new Request('http://x/api/setup', { method: 'POST', body: JSON.stringify(req('bouncy shoe')), headers: { 'x-dm-visitor': 'test-visitor-1' } }))
      await vi.advanceTimersByTimeAsync(1000)
      const res = await pending
      expect(res.status).toBe(200)
      expect(((await res.json()) as { recipe: { feel: string } }).recipe.feel).toBe('bounce')
    } finally {
      vi.useRealTimers()
      vi.unstubAllEnvs()
    }
    expect((await POST(new Request('http://x/api/setup', { method: 'POST', body: '{nope' }))).status).toBe(400)
    expect((await POST(new Request('http://x/api/setup', { method: 'POST', body: 'x'.repeat(3000) }))).status).toBe(413)
    expect(GET().status).toBe(405)
  })
})
