import fc from 'fast-check'
import { describe, expect, it, vi } from 'vitest'
import { PLAN_MAX_TOKENS, PROMPT_MAX, VISITOR_DAILY } from '../src/ai/limits'
import { busiestWords, conceptGaps, conceptProblems, hasMovingPath, motionOf, parsePlan, repairPlan } from '../src/ai/plan'
// (the Gemini key in these tests is the stand-in 'test-key'; real keys live only in the host's environment)
import {
  BODY_MAX,
  CONTEXT_MAX,
  DailyCounts,
  GEMINI_MAX_OUTPUT_TOKENS,
  GEMINI_URL,
  PHOTO_MAX,
  RETRY_WITHIN_MS,
  THINKING_LEVELS,
  configLabel,
  geminiConfig,
  geminiUrl,
  ProviderError,
  GET,
  NOVA_MODEL_ID,
  NOVA_REGION,
  PLAN_SCHEMA,
  POST,
  SYSTEM_PROMPT,
  dailyCap,
  geminiBody,
  geminiProvider,
  geminiText,
  handleSetup,
  mockPlan,
  mockProvider,
  novaInput,
  parseRequest,
  pickProvider,
  planFromText,
  previousMotion,
  safeProviderDetail,
  stripNulls,
  providerName,
  visitorKey,
} from './setup'
import type { Provider, SetupDeps, SetupRequest } from './setup'
import { hookOf, moodOf, offersOf, productOf } from './mockDesigner'

const req = (prompt: string, over: Partial<SetupRequest> = {}): SetupRequest => ({ prompt, size: 'reel', hasPhoto: false, ...over })
const DAY = Date.UTC(2026, 9, 31, 12)
const instant: Provider = async (r) => JSON.stringify(mockPlan(r))
const deps = (over: Partial<SetupDeps> = {}): SetupDeps => ({ counts: new DailyCounts(), now: () => DAY, provider: instant, ...over })

describe('request check (R4.2)', () => {
  it('takes exactly prompt, size and hasPhoto', () => {
    expect(parseRequest({ prompt: ' New sneakers ', size: 'post', hasPhoto: true })).toEqual({ prompt: 'New sneakers', size: 'post', hasPhoto: true })
    expect(parseRequest({ prompt: 'x', size: 'custom', hasPhoto: false })).not.toBeNull()
  })

  it('takes an optional context (the current version, as words or a plan) up to its limit, never empty or not text', () => {
    const base = { prompt: 'Make it slower', size: 'reel', hasPhoto: false }
    expect(parseRequest({ ...base, context: 'The scene is 1080 by 1920.' })).toEqual({ ...base, context: 'The scene is 1080 by 1920.' })
    expect(parseRequest({ ...base, context: 'x'.repeat(CONTEXT_MAX) })).not.toBeNull()
    for (const context of ['', 'x'.repeat(CONTEXT_MAX + 1), 5, null, { plan: 1 }]) expect(parseRequest({ ...base, context }), String(context)).toBeNull()
    expect(parseRequest({ ...base, context: 'ok', extra: 1 })).toBeNull()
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

describe('mock provider: the stand-in designer (not an AI, not a template picker)', () => {
  it('designs a plan of its own: four beats, texts from the seller\'s words, no template anywhere', () => {
    const plan = mockPlan(req('Make a bouncy reel for my new sneakers, 20% off this week', { hasPhoto: true }))
    expect(JSON.stringify(plan)).not.toMatch(/template|product-reveal|price-tag|phone-slide|logo-pop/)
    const texts = plan.objects.filter((o) => o.kind === 'text').map((o) => o.text)
    expect(texts).toContain('20% OFF')
    expect(texts[0]).toMatch(/sneakers/i)
    expect(plan.objects.some((o) => o.kind === 'photo')).toBe(true)
    expect(plan.paths.some((p) => p.feel === 'bounce')).toBe(true)
  })

  it('takes the product, the offers and the mood from the words', () => {
    expect(productOf('handmade leather bags, slow and classy')).toBe('handmade leather bags')
    expect(productOf('coffee shop happy hour 3-5pm')).toMatch(/coffee/i)
    expect(offersOf('phone case, 2 for $25')).toContain('2 for $25')
    expect(offersOf('My burgers are $12 each')).toContain('$12 each')
    expect(offersOf('coffee happy hour 3-5pm')).toContain('3-5pm')
    expect(offersOf('yoga class, free first session')).toContain('free first session')
    expect(hookOf('Say "Back in stock" now')).toBe('Back in stock')
    expect(moodOf('slow and classy').feel).toBe('glide')
    expect(moodOf('a bouncy video').feel).toBe('bounce')
  })

  it('a change to a plan keeps everything the seller did not ask to change', () => {
    const first = mockPlan(req('Burgers $12 each', { hasPhoto: false }))
    const slower = mockPlan(req('Make it slower', { context: JSON.stringify(first) }))
    expect(slower.paths.every((p, i) => p.speed < (first.paths[i]?.speed ?? 0) || p.speed === 0)).toBe(true)
    expect(slower.objects.map((o) => o.text)).toEqual(first.objects.map((o) => o.text))
    expect(slower.background).toEqual(first.background)
    const bigger = mockPlan(req('Put the price bigger', { context: JSON.stringify(first) }))
    const price = (p: typeof first) => p.objects.find((o) => /\$/.test(o.text ?? ''))?.style?.size ?? 0
    expect(price(bigger)).toBeGreaterThan(price(first))
    const title = (p: typeof first) => p.objects.find((o) => o.kind === 'text' && !/[$%\d]/.test(o.text ?? ''))?.style?.size
    expect(title(bigger)).toBe(title(first))
  })

  it('a change to a scene that has no plan (told in words) keeps its words', () => {
    const plan = mockPlan(req('Make it exciting', { context: 'The scene is 1080 by 1920 pixels. Words: “Sneakers” “20% off”.' }))
    const texts = plan.objects.filter((o) => o.kind === 'text').map((o) => o.text)
    expect(texts[0]).toBe('SNEAKERS')
  })

  it('without a photo the hero is a bold shape, and nothing asks for a photo', () => {
    const plan = mockPlan(req('Burgers $12 each'))
    expect(plan.objects.some((o) => o.kind === 'photo')).toBe(false)
    expect(plan.objects.some((o) => o.kind === 'shape')).toBe(true)
  })

  it('[PBT] every prompt gives a structurally valid plan that repairs to something drawable', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: PROMPT_MAX }), fc.constantFrom('reel', 'post', 'wide', 'custom' as const), fc.boolean(), (prompt, size, hasPhoto) => {
        const plan = parsePlan(JSON.parse(JSON.stringify(mockPlan({ prompt, size, hasPhoto }))))
        expect(plan).not.toBeNull()
        if (!plan) return
        const { plan: fixed } = repairPlan(plan, { width: 1080, height: 1920, hasPhoto })
        expect(fixed.objects.length).toBeGreaterThan(0)
        expect(busiestWords(fixed)).toBeLessThanOrEqual(6)
      }),
      { numRuns: 100 },
    )
  })

  it('waits a short fake delay before answering', async () => {
    const sleep = vi.fn(async () => {})
    const text = await mockProvider(sleep)(req('shoe'))
    expect(sleep).toHaveBeenCalledWith(900)
    expect(planFromText(text)).not.toBeNull()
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

describe('provider answers are checked again (strict plan, one retry, never a template)', () => {
  it('words, or a plan that breaks the shape, are asked for a second time and then a 502', async () => {
    const calls = vi.fn(async () => 'Sure! Here you go')
    expect(await handleSetup(req('x'), 'v:a', {}, deps({ provider: calls }))).toEqual({ status: 502, body: { error: 'invalid' } })
    expect(calls).toHaveBeenCalledTimes(2)
    expect((await handleSetup(req('x'), 'v:a', {}, deps({ provider: async () => '{"template":"logo-pop"}' }))).status).toBe(502)
  })

  it('a bad first answer and a good second one is a 200', async () => {
    const answers = ['not json', JSON.stringify(mockPlan(req('shoe')))]
    const provider: Provider = async () => answers.shift() ?? ''
    expect((await handleSetup(req('shoe'), 'v:a', {}, deps({ provider }))).status).toBe(200)
  })

  it('a fenced JSON answer is read', () => {
    const p = mockPlan(req('shoe'))
    expect(planFromText('```json\n' + JSON.stringify(p) + '\n```')).toEqual(p)
  })

  it('a provider error is a 500, a slow one a 504', async () => {
    expect((await handleSetup(req('x'), 'v:a', {}, deps({ provider: async () => Promise.reject(new Error('down')) }))).status).toBe(500)
    const slow: Provider = () => new Promise(() => {})
    expect(await handleSetup(req('x'), 'v:a', {}, deps({ provider: slow, timeoutMs: 5 }))).toEqual({ status: 504, body: { error: 'timeout' } })
  })
})

describe('[PBT] whatever the provider says', () => {
  it('a 200 always carries a valid plan; anything else is a 502, never a scene made of a template', async () => {
    await fc.assert(
      fc.asyncProperty(fc.oneof(fc.string({ maxLength: 200 }), fc.anything().map((v) => JSON.stringify(v) ?? 'null')), async (text) => {
        const answer = await handleSetup(req('shoe'), `v:${Math.random()}`, {}, deps({ provider: async () => text }))
        if (answer.status === 200) {
          expect(parsePlan(answer.body.plan)).not.toBeNull()
          expect(JSON.stringify(answer.body)).not.toMatch(/template/)
        } else expect(answer.status).toBe(502)
      }),
      { numRuns: 150 },
    )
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
    expect(planFromText(await pickProvider({}, sleep, fetchFn)(req('shoe')))).not.toBeNull()
    await expect(pickProvider({ SETUP_PROVIDER: 'nova' }, sleep, fetchFn)(req('shoe'))).rejects.toThrow(/SECOND OPTION|REAL PROVIDER SPOT|not switched on/)
    expect((await handleSetup(req('x'), 'v:a', {}, deps({ provider: pickProvider({ SETUP_PROVIDER: 'gemini' }, sleep, fetchFn) }))).status).toBe(500)
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('Nova 2 Lite in eu-north-1, answer capped', () => {
    expect(NOVA_REGION).toBe('eu-north-1')
    expect(NOVA_MODEL_ID).toBe('eu.amazon.nova-2-lite-v1:0')
    const input = novaInput(req('shoe'))
    expect(input.modelId).toBe(NOVA_MODEL_ID)
    expect(input.inferenceConfig.maxTokens).toBe(PLAN_MAX_TOKENS)
  })
})

describe('Gemini provider (live; fetch is mocked, the key is a stand-in)', () => {
  const KEY = 'test-key'
  const good = mockPlan(req('Burgers, $12 each'))
  const geminiAnswer = (text: string, status = 200) =>
    new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text }] } }] }), { status, headers: { 'content-type': 'application/json' } })
  const withFetch = (fetchFn: typeof fetch, timeoutMs?: number) => deps({ provider: geminiProvider(KEY, fetchFn), timeoutMs })

  it('asks gemini-3.5-flash-lite with the key in a header, JSON with the plan schema, medium thinking, room for the thinking', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => geminiAnswer(JSON.stringify(good)))
    const answer = await handleSetup(req('Burgers, $12 each', { hasPhoto: true }), 'v:a', {}, withFetch(fetchFn))
    expect(answer).toEqual({ status: 200, body: { plan: good } })
    const [url, init] = fetchFn.mock.calls[0] ?? []
    expect(url).toBe(GEMINI_URL)
    expect(String(url)).toContain('models/gemini-3.5-flash-lite:generateContent')
    expect(String(url)).not.toContain(KEY)
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY)
    const body = JSON.parse(String(init?.body))
    expect(body.generationConfig).toEqual({
      responseMimeType: 'application/json',
      responseJsonSchema: JSON.parse(JSON.stringify(PLAN_SCHEMA)),
      maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS,
      thinkingConfig: { thinkingLevel: 'medium' },
    })
    expect(body.generationConfig).not.toHaveProperty('temperature')
    // no photo was attached: only the words go out
    expect(JSON.parse(body.contents[0].parts[0].text)).toEqual({ prompt: 'Burgers, $12 each', size: 'reel', hasPhoto: true })
    expect(body.systemInstruction.parts[0].text).toBe(SYSTEM_PROMPT)
  })

  it('bad JSON or a plan that breaks the shape is a 502 (after the one retry)', async () => {
    expect(await handleSetup(req('x'), 'v:a', {}, withFetch(async () => geminiAnswer('{"duration": 6,')))).toEqual({ status: 502, body: { error: 'invalid' } })
    expect((await handleSetup(req('x'), 'v:a', {}, withFetch(async () => geminiAnswer(JSON.stringify({ ...good, extra: true }))))).status).toBe(502)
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
})

describe('the instructions are motion principles, not templates (docs/design/ai-motion-brain.md)', () => {
  it('name no template, give no finished example, and say no hashtags or emojis', () => {
    expect(SYSTEM_PROMPT).not.toMatch(/product-reveal|price-tag-drop|phone-slide-in|logo-pop|template id|\bblank\b/i)
    expect(SYSTEM_PROMPT).toMatch(/There are no templates/)
    // no finished plan in the prompt (a line of JSON), and no worked example
    expect(SYSTEM_PROMPT.split('\n').filter((l) => l.startsWith('{') || l.startsWith('"'))).toEqual([])
    expect(SYSTEM_PROMPT).not.toMatch(/Examples?:/)
    expect(SYSTEM_PROMPT).toMatch(/No hashtags, no emojis/)
  })

  it('carry the principles: beats, big type, about 6 words, staggered arrivals, calm background, contrast, the safe area', () => {
    for (const part of [/hook/, /hero/, /offer/, /CTA/, /6 words/, /1 second per 3 words/, /80-150 ms/, /Energetic moods: bounce/, /strong contrast/, /8% margin/, /12% at the bottom/, /5-8 seconds/]) {
      expect(SYSTEM_PROMPT).toMatch(part)
    }
  })

  it('describe every engine part the plan has', () => {
    for (const word of ['line', 'arc', 'wave', 'zigzag', 's-curve', 'circle', 'spiral', 'point', 'glide', 'bounce', 'zip', 'steady', 'pop', 'wipe-left', 'wipe-up', 'fade', 'burst', 'pill', 'startAt', 'turnWithPath', 'backAndForth']) {
      expect(SYSTEM_PROMPT).toContain(word)
    }
  })

  it('dollars only; the seller\'s own words are reused exactly', () => {
    expect((SYSTEM_PROMPT.match(/\p{Sc}/gu) ?? []).every((c) => c === '$')).toBe(true)
    expect(SYSTEM_PROMPT).toMatch(/Reuse their prices, percentages, names, places and dates exactly/)
  })

  it('the schema asks for exactly the plan, no template field, nothing extra', () => {
    const schema = JSON.parse(JSON.stringify(PLAN_SCHEMA)) as { required: string[]; properties: Record<string, unknown>; additionalProperties: boolean }
    expect(schema.required).toEqual(['concept', 'duration', 'background', 'paths', 'objects'])
    // the concept is first: the model writes its idea before the design
    expect(Object.keys(schema.properties)).toEqual(['concept', 'duration', 'background', 'paths', 'objects'])
    expect(schema.additionalProperties).toBe(false)
    expect(JSON.stringify(schema)).not.toMatch(/template/i)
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
      const body = (await res.json()) as { plan: { duration: number; paths: { feel: string }[] } }
      expect(body.plan.paths.some((p) => p.feel === 'bounce')).toBe(true)
    } finally {
      vi.useRealTimers()
      vi.unstubAllEnvs()
    }
    expect((await POST(new Request('http://x/api/setup', { method: 'POST', body: '{nope' }))).status).toBe(400)
    expect((await POST(new Request('http://x/api/setup', { method: 'POST', body: 'x'.repeat(BODY_MAX + 1) }))).status).toBe(413)
    expect(GET().status).toBe(405)
  })
})

describe('thinking, the concept, the photo and the context (29 Nov)', () => {
  const base = { prompt: 'sneakers 20% off', size: 'reel', hasPhoto: true } as const
  const deps = (provider: Provider, extra: Partial<SetupDeps> = {}): SetupDeps => ({ counts: new DailyCounts(), now: () => Date.UTC(2026, 10, 29), provider, ...extra })

  it('the default model is gemini-3.5-flash-lite with medium thinking (Flash timed out at 27 s on the free tier), and the output cap leaves room for the thinking', () => {
    expect(GEMINI_URL).toContain('models/gemini-3.5-flash-lite:generateContent')
    const cfg = geminiBody(base).generationConfig
    expect(cfg.thinkingConfig).toEqual({ thinkingLevel: 'medium' })
    expect(cfg.maxOutputTokens).toBe(GEMINI_MAX_OUTPUT_TOKENS)
    expect(GEMINI_MAX_OUTPUT_TOKENS).toBeGreaterThanOrEqual(PLAN_MAX_TOKENS + 6_000)
  })

  it('the photo goes as its own JPEG part, never inside the JSON words', () => {
    const body = geminiBody({ ...base, photo: 'QUJD' })
    const parts = body.contents[0]?.parts ?? []
    expect(parts).toHaveLength(2)
    expect(JSON.parse((parts[0] as { text: string }).text)).toEqual(base)
    expect(parts[1]).toEqual({ inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } })
    expect(geminiBody(base).contents[0]?.parts).toHaveLength(1)
  })

  it('a request may carry a photo only with hasPhoto, as base64, within the limit', () => {
    expect(parseRequest({ ...base, photo: 'QUJD' })?.photo).toBe('QUJD')
    expect(parseRequest({ ...base, hasPhoto: false, photo: 'QUJD' })).toBeNull()
    for (const photo of ['', 'not base64!', 5, 'A'.repeat(PHOTO_MAX + 1)]) expect(parseRequest({ ...base, photo }), String(photo).slice(0, 10)).toBeNull()
  })

  it('a whole plan with its concept fits the context limit, and the system prompt asks for the concept first', () => {
    expect(JSON.stringify(mockPlan({ ...base, hasPhoto: false })).length).toBeLessThan(CONTEXT_MAX)
    expect(SYSTEM_PROMPT).toMatch(/write this in the concept, first/)
    expect(SYSTEM_PROMPT).toMatch(/WHOLE new plan/)
    expect(SYSTEM_PROMPT).toMatch(/photo.*attached/i)
  })

  it('a plan that does not follow its own concept gets one more try; the second answer is taken', async () => {
    const good = mockPlan({ ...base, hasPhoto: false })
    const lost = { ...good, concept: { ...good.concept!, beats: good.concept!.beats.map((b) => ({ ...b, from: 8, to: 9 })) } }
    const answers = [JSON.stringify(lost), JSON.stringify(good)]
    const provider = vi.fn<Provider>(async () => answers.shift() ?? '')
    expect((await handleSetup(base, 'v:a', {}, deps(provider))).status).toBe(200)
    expect(provider).toHaveBeenCalledTimes(2)
    // twice off: the plan is still taken (the repair stretches the beats), not an error
    const again = vi.fn<Provider>(async () => JSON.stringify(lost))
    expect((await handleSetup(base, 'v:b', {}, deps(again))).status).toBe(200)
    expect(again).toHaveBeenCalledTimes(2)
  })

  it('the stand-in says so in its answer; a real provider does not', async () => {
    const plan = mockPlan({ ...base, hasPhoto: false })
    const mock = await handleSetup(base, 'v:a', {}, deps(async () => JSON.stringify(plan), { standIn: true }))
    expect(mock).toEqual({ status: 200, body: { plan, standIn: true } })
    const real = await handleSetup(base, 'v:b', {}, deps(async () => JSON.stringify(plan)))
    expect(real).toEqual({ status: 200, body: { plan } })
  })
})

describe('what Gemini accepts, and the one safe log line (29 Nov)', () => {
  const base = { prompt: 'New sneakers, 20% off, make it bouncy', size: 'reel', hasPhoto: false } as const
  const KEY_ = 'test-key'
  const deps = (provider: Provider, lines: string[]): SetupDeps => ({ counts: new DailyCounts(), now: () => Date.UTC(2026, 10, 29), provider, log: (l) => lines.push(l) })
  const gemini = (status: number, body: unknown): Provider => geminiProvider(KEY_, async () => new Response(JSON.stringify(body), { status }), (l) => lines0.push(l))
  const lines0: string[] = []

  /** Every keyword used in the schema, at any depth. */
  const keywords = (node: unknown, found = new Set<string>()): Set<string> => {
    if (Array.isArray(node)) node.forEach((n) => keywords(n, found))
    else if (typeof node === 'object' && node !== null) {
      for (const [k, v] of Object.entries(node)) {
        // property names are not keywords: only look inside what a property holds
        if (k === 'properties') Object.values(v as object).forEach((p) => keywords(p, found))
        else {
          found.add(k)
          keywords(v, found)
        }
      }
    }
    return found
  }

  it('the schema only uses keywords Gemini accepts: no pattern, no length limits, no numeric enum', () => {
    const used = keywords(JSON.parse(JSON.stringify(PLAN_SCHEMA)))
    for (const bad of ['pattern', 'minLength', 'maxLength', 'uniqueItems', 'minProperties', 'maxProperties', '$ref', 'anyOf']) expect(used.has(bad), bad).toBe(false)
    const allowed = new Set(['type', 'properties', 'required', 'additionalProperties', 'items', 'minItems', 'maxItems', 'enum', 'description', 'minimum', 'maximum'])
    expect([...used].filter((k) => !allowed.has(k))).toEqual([])
    const weight = (PLAN_SCHEMA.properties.objects.items.properties.style.properties.weight) as { type: string; enum?: unknown }
    expect(weight.type).toBe('integer')
    expect(weight.enum).toBeUndefined()
  })

  it('array bounds stay small: only the concept\'s beats have them, and the objects schema has no optional fields', () => {
    const json = JSON.stringify(PLAN_SCHEMA)
    expect(json.match(/"minItems"/g)?.length).toBe(1)
    const item = PLAN_SCHEMA.properties.objects.items
    expect([...item.required].sort()).toEqual(Object.keys(item.properties).sort())
  })

  it('the request is what Gemini 3.5 takes: lower-case medium thinking, 10,000 output tokens, the image as an inline JPEG part', () => {
    const body = geminiBody({ ...base, hasPhoto: true, photo: 'QUJD' })
    expect(body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'medium' })
    expect(body.generationConfig.maxOutputTokens).toBe(10_000)
    expect(body.contents[0]?.parts[1]).toEqual({ inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } })
  })

  it('an answer with nulls for the fields it left out is a valid plan', () => {
    const plan = mockPlan(base)
    const withNulls = JSON.stringify({
      ...plan,
      objects: plan.objects.map((o) => ({ text: null, style: null, shape: null, color: null, size: null, ...o })),
    })
    expect(planFromText(withNulls)).toEqual(plan)
    expect(stripNulls({ a: null, b: [{ c: null, d: 1 }] })).toEqual({ b: [{ d: 1 }] })
  })

  it('a Gemini error is logged as one safe line: status, Google\'s status word and message; never the prompt, the key, the photo or the plan', async () => {
    const lines: string[] = []
    const answer = await handleSetup({ ...base, hasPhoto: true, photo: 'UEhPVE8=', context: 'CONTEXT-TEXT' }, 'v:a', {}, deps(gemini(400, { error: { code: 400, status: 'INVALID_ARGUMENT', message: `Invalid JSON payload. Unknown name "pattern" at 'generation_config.response_json_schema'. key=${'AI' + 'za' + 'x'.repeat(35)}` } }), lines))
    expect(answer).toEqual({ status: 500, body: { error: 'failed' } })
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(/^\[setup\] gemini 400 INVALID_ARGUMENT \(\d+ ms\): Invalid JSON payload\. Unknown name "pattern"/)
    for (const secret of ['sneakers', KEY_, 'UEhPVE8=', 'CONTEXT-TEXT', 'AI' + 'za']) expect(lines.join('\n')).not.toContain(secret)
  })

  it('safeProviderDetail keeps a word and a short message, and drops keys and long text', () => {
    expect(safeProviderDetail({ error: { status: 'INVALID_ARGUMENT', message: 'x'.repeat(900) } }).detail).toHaveLength(300)
    expect(safeProviderDetail({ error: { status: 'not a word!', message: 5 } })).toEqual({ code: 'ERROR', detail: '' })
    expect(safeProviderDetail('<html>').code).toBe('ERROR')
    expect(new ProviderError('gemini', 503, 'UNAVAILABLE', '').message).toBe('gemini 503 UNAVAILABLE')
  })

  it('a plan that cannot be read is logged once, with no content, and is a 502', async () => {
    const lines: string[] = []
    const answer = await handleSetup(base, 'v:a', {}, deps(async () => 'not json at all, sneakers', lines))
    expect(answer.status).toBe(502)
    expect(lines).toEqual(['[setup] the provider answered, but not with a usable plan'])
  })

  it('every call logs one line: model, thinking level, milliseconds and the finish reason; no content', async () => {
    let t = 1_000
    const clock = () => (t += 2_000) // two reads per call
    for (const [finish, expected] of [['STOP', 'STOP'], ['MAX_TOKENS', 'MAX_TOKENS'], [undefined, 'none']] as const) {
      const out: string[] = []
      const answer = { candidates: [{ ...(finish ? { finishReason: finish } : {}), content: { parts: [{ text: 'SECRET PLAN TEXT' }] } }] }
      const provider = geminiProvider(KEY_, async () => new Response(JSON.stringify(answer), { status: 200 }), (l) => out.push(l), clock)
      const text = await provider({ ...base }, undefined)
      expect(text).toBe('SECRET PLAN TEXT')
      expect(out).toHaveLength(1)
      expect(out[0]).toMatch(new RegExp(`^\\[setup\\] gemini-3\\.5-flash-lite thinking medium \\d+ ms finish ${expected}$`))
      expect(out[0]).not.toMatch(/SECRET|sneakers/i)
    }
  })

  it('the time is the time Gemini took', async () => {
    const out: string[] = []
    let now = 0
    const slow: typeof fetch = async () => {
      now += 12_345
      return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{}' }] } }] }), { status: 200 })
    }
    await geminiProvider(KEY_, slow, (l) => out.push(l), () => now)({ ...base }, undefined)
    expect(out).toEqual(['[setup] gemini-3.5-flash-lite thinking medium 12345 ms finish STOP'])
  })
})

describe('the concept retry never doubles the wait (29 Nov)', () => {
  const base = { prompt: 'sneakers 20% off', size: 'reel', hasPhoto: false } as const
  const good = mockPlan(base)
  const lost = { ...good, concept: { ...good.concept!, beats: good.concept!.beats.map((b) => ({ ...b, from: 8, to: 9 })) } }

  /** A clock the provider moves: each call to the provider takes `took` ms. */
  function run(took: number, answers: unknown[]) {
    let t = 0
    const provider = vi.fn<Provider>(async () => {
      t += took
      return JSON.stringify(answers.shift() ?? lost)
    })
    const deps: SetupDeps = { counts: new DailyCounts(), now: () => t, provider, log: () => undefined }
    return { provider, answer: handleSetup(base, 'v:a', {}, deps) }
  }

  it('a quick first call (under 8 s) that disagrees with its concept is asked again', async () => {
    const { provider, answer } = run(3_000, [lost, good])
    expect((await answer).status).toBe(200)
    expect(provider).toHaveBeenCalledTimes(2)
  })

  it('a slow first call (8 s or more) is not asked again: the first answer is taken and repaired', async () => {
    const { provider, answer } = run(8_000, [lost, good])
    const done = await answer
    expect(done.status).toBe(200)
    expect(provider).toHaveBeenCalledTimes(1)
    if (done.status === 200) expect(done.body.plan.concept?.beats).toEqual(lost.concept.beats) // repaired later, in the browser
  })

  it('the limit is 8 s', () => {
    expect(RETRY_WITHIN_MS).toBe(8_000)
  })
})

describe('SETUP_MODEL and SETUP_THINKING, and the timeout line (29 Nov)', () => {
  const base = { prompt: 'sneakers 20% off', size: 'reel', hasPhoto: false } as const

  it('the defaults are gemini-3.5-flash-lite and medium', () => {
    expect(geminiConfig({})).toEqual({ model: 'gemini-3.5-flash-lite', thinking: 'medium' })
    expect(configLabel(geminiConfig({}))).toBe('gemini-3.5-flash-lite thinking medium')
  })

  it('the environment switches the model and the thinking level without a code change', () => {
    expect(geminiConfig({ SETUP_MODEL: 'gemini-3.5-flash', SETUP_THINKING: 'low' })).toEqual({ model: 'gemini-3.5-flash', thinking: 'low' })
    expect(geminiConfig({ SETUP_MODEL: ' Gemini-3.5-Flash ', SETUP_THINKING: ' HIGH ' })).toEqual({ model: 'gemini-3.5-flash', thinking: 'high' })
    for (const level of THINKING_LEVELS) expect(geminiConfig({ SETUP_THINKING: level }).thinking).toBe(level)
  })

  it('anything that is not a Gemini id or a known level falls back to the defaults (the id goes into the URL)', () => {
    for (const model of ['', 'gpt-5', 'gemini-3.5-flash/../../x', 'gemini-3.5 flash', 'gemini-', 'https://evil.example/gemini-x', 'gemini-3.5-flash?key=1']) {
      expect(geminiConfig({ SETUP_MODEL: model }).model, model).toBe('gemini-3.5-flash-lite')
    }
    for (const level of ['', 'max', 'medium!', '3']) expect(geminiConfig({ SETUP_THINKING: level }).thinking, level).toBe('medium')
  })

  it('the provider asks the model and level it was given', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{}' }] } }] }), { status: 200 }))
    const provider = pickProvider({ GEMINI_API_KEY: 'test-key', SETUP_MODEL: 'gemini-3.5-flash', SETUP_THINKING: 'low' }, async () => undefined, fetchFn)
    await provider(base, undefined)
    const [url, init] = fetchFn.mock.calls[0] ?? []
    expect(url).toBe(geminiUrl('gemini-3.5-flash'))
    expect(JSON.parse(String(init?.body)).generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' })
  })

  it('a timeout writes the timing line too: model, thinking level, ms, aborted; and no content', async () => {
    const lines: string[] = []
    const never: Provider = (_req, signal) => new Promise((_resolve, reject) => signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))
    const answer = await handleSetup(base, 'v:a', {}, { counts: new DailyCounts(), now: Date.now, provider: never, timeoutMs: 30, log: (l) => lines.push(l), label: configLabel(geminiConfig({})) })
    expect(answer).toEqual({ status: 504, body: { error: 'timeout' } })
    expect(lines).toEqual(['[setup] gemini-3.5-flash-lite thinking medium 30 ms aborted'])
    expect(lines.join('')).not.toMatch(/sneakers/i)
  })
})

describe('motion, rhythm and short words in the instructions and the stand-in (30 Nov)', () => {
  const ask = (prompt: string, hasPhoto = true) => ({ prompt, size: 'reel' as const, hasPhoto })
  const plans = [
    'Make a bouncy reel for my new sneakers, 20% off this week',
    'My burgers are $12 each, make the price drop in',
    'We\'re opening our new shop this Saturday, make it exciting',
    'Show off my handmade leather bags, slow and classy',
  ]

  it('the instructions say: the hero rides a moving path, vary the rhythm, short punchy words', () => {
    expect(SYSTEM_PROMPT).toMatch(/MOTION ALONG A PATH IS THE WHOLE POINT/)
    expect(SYSTEM_PROMPT).toMatch(/hero.*MUST ride a real moving path/s)
    expect(SYSTEM_PROMPT).toMatch(/Use "point" only for what should hold still/)
    expect(SYSTEM_PROMPT).toMatch(/at least one moving path/i)
    expect(SYSTEM_PROMPT).toMatch(/Do not cut it into equal parts/)
    expect(SYSTEM_PROMPT).toMatch(/NEVER paste the seller's sentence/)
    expect(SYSTEM_PROMPT).toMatch(/Juicy burgers/)
    expect(SYSTEM_PROMPT).toMatch(/\$12 each/)
  })

  it('[the stand-in] the hero always rides a moving path, with and without a photo', () => {
    for (const prompt of plans) for (const hasPhoto of [true, false]) {
      const plan = mockPlan(ask(prompt, hasPhoto))
      const hero = plan.objects.find((o) => o.pathId === 'hero')
      expect(hero, prompt).toBeDefined()
      expect(plan.paths.find((p) => p.id === 'hero')?.shape, prompt).not.toBe('point')
      expect(hasMovingPath(plan), prompt).toBe(true)
    }
  })

  it('[the stand-in] the beats are not equal parts, and they follow the mood and the words', () => {
    const lengths = (prompt: string) => mockPlan(ask(prompt)).concept!.beats.map((b) => Math.round((b.to - b.from) * 10) / 10)
    for (const prompt of plans) {
      const l = lengths(prompt)
      expect(new Set(l).size, `${prompt}: ${l}`).toBeGreaterThan(1)
      // a longer hold on the offer than the call to action
      expect(l[2]!, prompt).toBeGreaterThan(l[3]!)
    }
    // a playful brief has a quicker hook than a calm one, and more than one offer holds the offer line longer
    expect(mockPlan(ask(plans[0]!)).concept!.beats[0]!.to).toBeLessThan(mockPlan(ask(plans[3]!)).concept!.beats[0]!.to / (mockPlan(ask(plans[3]!)).duration / mockPlan(ask(plans[0]!)).duration))
    expect(lengths(plans[0]!)).not.toEqual(lengths(plans[3]!))
  })

  it('[the stand-in] every plan follows its own concept', () => {
    for (const prompt of plans) for (const hasPhoto of [true, false]) expect(conceptProblems(mockPlan(ask(prompt, hasPhoto))), prompt).toEqual([])
  })

  it('[the stand-in] on-post words are short: never the seller\'s sentence, prices kept exactly', () => {
    for (const prompt of plans) {
      const texts = mockPlan(ask(prompt)).objects.flatMap((o) => (o.kind === 'text' ? [o.text ?? ''] : []))
      for (const t of texts) {
        expect(t.split(/\s+/).length, `${prompt} -> ${t}`).toBeLessThanOrEqual(4)
        expect(t.toLowerCase(), prompt).not.toBe(prompt.toLowerCase())
        expect(t, prompt).not.toMatch(/make (it|the)|bouncy|price drop in/i)
      }
    }
    const burgers = mockPlan(ask(plans[1]!)).objects.flatMap((o) => (o.kind === 'text' ? [o.text ?? ''] : []))
    expect(burgers.join(' | ')).toMatch(/BURGERS/)
    expect(burgers.join(' | ')).toMatch(/\$12 EACH/)
    expect(mockPlan(ask(plans[0]!)).objects.flatMap((o) => (o.text ? [o.text] : [])).join(' ')).toMatch(/20% OFF/)
  })
})

describe('the playbook in the prompt, the richer concept and the variety rule (30 Nov)', () => {
  const base = { prompt: 'sneakers 20% off', size: 'reel', hasPhoto: true } as const

  it('the prompt carries the playbook as inspiration: every path idea, the thinking steps, the copywriting rules', () => {
    for (const idea of ['Swoop in', 'Drop and bounce', 'Orbit', 'Figure-glide', 'Zigzag hype', 'Spiral reveal', 'Wave float', 'Slide-past', 'Hold point']) expect(SYSTEM_PROMPT).toContain(idea)
    expect(SYSTEM_PROMPT).toMatch(/inspiration, not templates: mix them, bend them, invent new ones, never copy one whole/)
    for (const word of ['personality', 'feeling', 'motionIdea']) expect(SYSTEM_PROMPT).toContain(word)
    expect(SYSTEM_PROMPT).toMatch(/single most important fact/)
    expect(SYSTEM_PROMPT).toMatch(/like a copywriter/)
    expect(SYSTEM_PROMPT).toMatch(/2-4 short on-post lines/)
    expect(SYSTEM_PROMPT).toMatch(/Reuse their prices, percentages, names, places and dates exactly/)
  })

  it('stays short so answers stay quick: the whole prompt is under 9,000 characters (about 2,000 tokens)', () => {
    expect(SYSTEM_PROMPT.length).toBeLessThan(9_000)
  })

  it('the schema writes the concept in order: personality, feeling, motionIdea, idea, then the beats, all required', () => {
    const concept = JSON.parse(JSON.stringify(PLAN_SCHEMA)).properties.concept as { required: string[]; properties: Record<string, unknown> }
    expect(Object.keys(concept.properties)).toEqual(['personality', 'feeling', 'motionIdea', 'idea', 'beats'])
    expect(concept.required).toEqual(['personality', 'feeling', 'motionIdea', 'idea', 'beats'])
  })

  it('[the stand-in] writes personality, feeling and motionIdea, and the hero path follows the idea', () => {
    for (const prompt of ['sneakers 20% off, bouncy', 'burgers $12 each', 'handmade leather bags, slow and classy', 'our new shop opens Saturday', 'phone cases 2 for $25']) {
      const plan = mockPlan({ ...base, prompt })
      expect(conceptGaps(plan), prompt).toEqual([])
      const hero = plan.paths.find((p) => p.id === 'hero')
      expect(motionOf(plan).mainPath, prompt).toBe(hero?.shape)
      expect(hero?.shape, prompt).not.toBe('point')
    }
    const shapes = new Set(['sneakers 20% off, bouncy', 'burgers $12 each', 'handmade leather bags, slow and classy', 'our new shop opens Saturday'].map((prompt) => mockPlan({ ...base, prompt }).paths.find((p) => p.id === 'hero')?.shape))
    expect(shapes.size).toBeGreaterThanOrEqual(4) // not one habit for every product
  })

  it('an answer without personality, feeling or a motionIdea is asked for again when quick, and taken when slow', async () => {
    const full = mockPlan({ ...base, hasPhoto: false })
    const bare = { ...full, concept: { idea: full.concept!.idea, beats: full.concept!.beats } }
    expect(conceptGaps(bare as typeof full)).toEqual(['personality', 'feeling', 'motionIdea'])
    for (const [took, calls] of [[2_000, 2], [9_000, 1]] as const) {
      let t = 0
      const answers = [bare, full]
      const provider = vi.fn<Provider>(async () => {
        t += took
        return JSON.stringify(answers.shift() ?? bare)
      })
      const answer = await handleSetup({ ...base, hasPhoto: false }, 'v:a', {}, { counts: new DailyCounts(), now: () => t, provider, log: () => undefined })
      expect(answer.status).toBe(200)
      expect(provider).toHaveBeenCalledTimes(calls)
    }
  })

  it('variety: the previous version\'s motionIdea, main path shape and beat lengths go to the model as previousMotion', () => {
    const plan = mockPlan({ ...base, prompt: 'burgers $12 each' })
    const context = JSON.stringify(plan)
    const prev = previousMotion(context)
    expect(prev?.mainPath).toBe('wave')
    expect(prev?.motionIdea).toMatch(/Wave float/)
    expect(prev?.beats).toHaveLength(4)
    const body = geminiBody({ ...base, prompt: 'make it different', context })
    const sent = JSON.parse((body.contents[0]?.parts[0] as { text: string }).text)
    expect(sent.previousMotion).toEqual(prev)
    expect(SYSTEM_PROMPT).toMatch(/previousMotion/)
    expect(SYSTEM_PROMPT).toMatch(/different main path shape and a different rhythm, unless the seller asked to keep the motion/)
  })

  it('no previousMotion for a first set-up, a scene summary or a bad context', () => {
    expect(previousMotion(undefined)).toBeNull()
    expect(previousMotion('The scene is 1080 by 1920 pixels')).toBeNull()
    expect(previousMotion('{"not":"a plan"}')).toBeNull()
    const body = geminiBody(base)
    expect(JSON.parse((body.contents[0]?.parts[0] as { text: string }).text)).not.toHaveProperty('previousMotion')
  })

  it('the concept parses with and without the new lines, and keeps them', () => {
    const plan = mockPlan({ ...base, hasPhoto: false })
    expect(parsePlan(JSON.parse(JSON.stringify(plan)))?.concept?.motionIdea).toBe(plan.concept?.motionIdea)
    const old = { ...plan, concept: { idea: plan.concept!.idea, beats: plan.concept!.beats } }
    expect(parsePlan(JSON.parse(JSON.stringify(old)))?.concept).toEqual(old.concept)
    expect(parsePlan({ ...JSON.parse(JSON.stringify(plan)), concept: { ...plan.concept, feeling: 5 } })).toBeNull()
    expect(repairPlan(plan, { width: 1080, height: 1920, hasPhoto: false }).plan.concept?.feeling).toBe(plan.concept?.feeling)
  })
})

