/**
 * The one server function for AI calls (Spec 5, R4): `POST /api/setup` turns a short prompt into a scene recipe.
 *
 * Every AI call in Draw Motion goes through this file (.kiro/steering/ai-setup.md). Switching provider is a change here plus
 * environment variables. `SETUP_PROVIDER` picks it: `gemini` (Google's Gemini 3.5 Flash Lite, the live one; the default
 * when `GEMINI_API_KEY` is set), `nova` (Amazon Nova 2 Lite on Amazon Bedrock, kept ready as the second option) or `mock`
 * (the default with no key, so local development and tests need nothing). Keys only ever come from environment variables,
 * never from code, logs or tests.
 *
 * Only the prompt, the size and a "has a photo" flag arrive here. The photo itself never leaves the browser.
 */
import {
  ANSWER_MAX_TOKENS,
  FEELS,
  MAX_PAUSES,
  MAX_TEXTS,
  PATHS,
  PROMPT_MAX,
  SIZES,
  TEMPLATE_IDS,
  TEXT_MAX,
  VISITOR_DAILY,
  cleanPrompt,
  parseRecipe,
} from '../src/ai/recipe'
import type { Recipe, RecipeFeel, RecipePath, RecipeSize, RecipeTemplate } from '../src/ai/recipe'

/** The sizes the start screen may send; `custom` keeps the visitor's own size in the browser. */
export const REQUEST_SIZES = ['reel', 'post', 'wide', 'custom'] as const
export type RequestSize = (typeof REQUEST_SIZES)[number]

export interface SetupRequest {
  prompt: string
  size: RequestSize
  hasPhoto: boolean
}

/**
 * What the provider is asked. It answers with text that should be a recipe as JSON. `signal` aborts the call when the
 * server gives up.
 */
export type Provider = (req: SetupRequest, signal?: AbortSignal) => Promise<string>

/** Thrown by a provider that is rate-limited (HTTP 429): the visitor sees the "lots of people" line. */
export class ProviderBusy extends Error {
  constructor() {
    super('the AI provider is busy (rate limited)')
    this.name = 'ProviderBusy'
  }
}

export const PROVIDER_NAMES = ['gemini', 'nova', 'mock'] as const
export type ProviderName = (typeof PROVIDER_NAMES)[number]

export interface SetupEnv {
  /** `gemini`, `nova` or `mock`. Unset: `gemini` when GEMINI_API_KEY is set, else `mock`. */
  SETUP_PROVIDER?: string
  /** The Gemini API key (a secret on the host). Never logged or sent anywhere but the Gemini API. */
  GEMINI_API_KEY?: string
  /** Set-ups allowed for everyone together each day. Unset or not a number: no global cap. */
  SETUP_DAILY_CAP?: string
}

export type SetupAnswer =
  | { status: 200; body: { recipe: Recipe } }
  | { status: 400 | 405 | 413; body: { error: 'bad-request' } }
  | { status: 429; body: { error: 'limit'; scope: 'visitor' | 'everyone' } }
  | { status: 502; body: { error: 'invalid' } }
  | { status: 504; body: { error: 'timeout' } }
  | { status: 500; body: { error: 'failed' } }

/** The provider has this long before the server gives up (the browser gives up at 10 s). */
export const PROVIDER_TIMEOUT_MS = 9_000
/** Bodies longer than this are refused before parsing. */
export const BODY_MAX = 2_000

// ---------------------------------------------------------------------------------------------------------------------
// Limits (R5.3): kept in memory per function instance and reset each day (DECISIONS: a shared store would be exact).

export class DailyCounts {
  private day = ''
  private total = 0
  private perVisitor = new Map<string, number>()

  /** Counts one set-up for `visitor` on the day of `now`, or says which limit stops it. */
  take(visitor: string, now: number, cap: number | null): 'ok' | 'visitor' | 'everyone' {
    const day = new Date(now).toISOString().slice(0, 10)
    if (day !== this.day) {
      this.day = day
      this.total = 0
      this.perVisitor.clear()
    }
    const mine = this.perVisitor.get(visitor) ?? 0
    if (mine >= VISITOR_DAILY) return 'visitor'
    if (cap !== null && this.total >= cap) return 'everyone'
    this.perVisitor.set(visitor, mine + 1)
    this.total += 1
    return 'ok'
  }
}

/** The global daily cap from `SETUP_DAILY_CAP`, or null when unset or not a whole number of 0 or more. */
export function dailyCap(env: SetupEnv): number | null {
  const raw = env.SETUP_DAILY_CAP?.trim()
  if (!raw || !/^\d+$/.test(raw)) return null
  return Number(raw)
}

// ---------------------------------------------------------------------------------------------------------------------
// Request check (R4.2)

/** The request when the body is exactly `{ prompt, size, hasPhoto }` with good values, else null. */
export function parseRequest(body: unknown): SetupRequest | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null
  const b = body as Record<string, unknown>
  const keys = Object.keys(b)
  if (keys.length !== 3 || !['prompt', 'size', 'hasPhoto'].every((k) => keys.includes(k))) return null
  const prompt = cleanPrompt(b.prompt)
  if (prompt === null) return null
  if (typeof b.size !== 'string' || !(REQUEST_SIZES as readonly string[]).includes(b.size)) return null
  if (typeof b.hasPhoto !== 'boolean') return null
  return { prompt, size: b.size as RequestSize, hasPhoto: b.hasPhoto }
}

// ---------------------------------------------------------------------------------------------------------------------
// Mock provider (R4.3): picks a pretend recipe from keywords, after a short delay so the steps can animate.

const has = (text: string, words: RegExp): boolean => words.test(text)

function mockTemplate(p: string): RecipeTemplate {
  // any currency sign counts, dollars first
  if (has(p, /price|sale|discount|deal|\d\s*off\b|\$|€|£|₦|%/)) return 'price-tag-drop'
  if (has(p, /phone|\bapp\b|mobile|screen/)) return 'phone-slide-in'
  if (has(p, /logo|brand|opening|intro/)) return 'logo-pop'
  if (has(p, /shoe|sneaker|product|bag|dress|bottle|new\b/)) return 'product-reveal'
  return 'product-reveal'
}

function mockFeel(p: string, template: RecipeTemplate): RecipeFeel {
  if (has(p, /bouncy|bounce|playful|fun\b/)) return 'bounce'
  if (has(p, /fast|quick|zip|snappy/)) return 'zip'
  if (has(p, /slow|calm|gentle|soft|smooth/)) return 'glide'
  if (has(p, /steady|even|constant/)) return 'steady'
  return template === 'price-tag-drop' || template === 'logo-pop' ? 'bounce' : 'glide'
}

function mockPath(p: string, template: RecipeTemplate): RecipePath {
  if (has(p, /circle|round|orbit|loop/)) return 'circle'
  if (has(p, /spiral|swirl|twirl/)) return 'spiral'
  if (has(p, /straight|line|slide/)) return 'line'
  if (has(p, /arc|curve|jump|hop/)) return 'arc'
  return template === 'phone-slide-in' ? 'line' : 'arc'
}

/** Prices and percentages from the prompt ("$12", "20% off"; any currency sign), plus anything in quotes, 3 lines of 30. */
export function mockTexts(prompt: string): string[] {
  const found: string[] = []
  const quoted = prompt.match(/["“”']([^"“”']{1,60})["“”']/g) ?? []
  for (const q of quoted) found.push(q.slice(1, -1))
  const money = prompt.match(/(?:[$€£₦]\s?\d[\d,]*(?:\.\d+)?)|(?:\d+(?:\.\d+)?\s?%(?:\s?off)?)/gi) ?? []
  found.push(...money)
  const lines = found.map((t) => t.replace(/\s+/g, ' ').trim().slice(0, 30).trim()).filter((t) => t.length > 0)
  return [...new Set(lines)].slice(0, 3)
}

/** The pretend recipe for a request. Pure, so it can be tested without the delay. */
export function mockRecipe(req: SetupRequest): Recipe {
  const p = req.prompt.toLowerCase()
  const template = mockTemplate(p)
  const size: RecipeSize = req.size === 'custom' ? 'reel' : req.size
  const pauses = has(p, /pause|stop|hold|wait/) ? [0.5] : []
  return { size, template, path: mockPath(p, template), feel: mockFeel(p, template), pauses, texts: mockTexts(req.prompt) }
}

/** How long the mock pretends to think. */
export const MOCK_DELAY_MS = 900

export function mockProvider(sleep: (ms: number) => Promise<void>): Provider {
  return async (req) => {
    await sleep(MOCK_DELAY_MS)
    return JSON.stringify(mockRecipe(req))
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// The instructions every real provider gets (Gemini and Nova share them).

export const SYSTEM_PROMPT = [
  'You set up a short social video for a small seller in Draw Motion. Answer with one JSON recipe only, no other words.',
  '',
  'Keys:',
  '- size: reel | post | wide. Use the size you are given; if it is "custom", use "reel".',
  '- template, pick the one that fits best:',
  '  product-reveal = a product photo glides in and is revealed.',
  '  price-tag-drop = any post with a price, discount or offer ($, %, "off", "buy 2 get 1").',
  '  phone-slide-in = ONLY apps, websites or phone screens.',
  '  logo-pop = a brand, a shop opening or a logo intro.',
  '  blank = when nothing fits.',
  '- path: line | arc | circle | spiral (how it moves).',
  '- feel: glide (smooth) | bounce (playful) | zip (fast) | steady (even).',
  '- pauses: 0 to 2 numbers between 0 and 1, where it stops for a moment. Usually [].',
  '- texts: 0 to 3 short lines, at most 30 characters each. Reuse the seller\'s own words, prices and places.',
  '  At most one short extra line such as "Order now". No hashtags, no emojis.',
  `The seller's words are at most ${PROMPT_MAX} characters. hasPhoto says if they added a product photo.`,
  '',
  'Examples:',
  '"New sneakers just dropped, make it bouncy" ->',
  '{"size":"reel","template":"product-reveal","path":"arc","feel":"bounce","pauses":[],"texts":["New sneakers","Just dropped"]}',
  '"Burgers, $12 each" ->',
  '{"size":"reel","template":"price-tag-drop","path":"line","feel":"steady","pauses":[],"texts":["Burgers","$12 each","Order now"]}',
  '"Grand opening of Ada\'s Salon this Saturday" ->',
  '{"size":"post","template":"logo-pop","path":"circle","feel":"bounce","pauses":[],"texts":["Ada\'s Salon","Grand opening","This Saturday"]}',
].join('\n')

/** The recipe as a JSON schema, for providers with structured output. `parseRecipe` still checks every answer. */
export const RECIPE_SCHEMA = {
  type: 'object',
  properties: {
    size: { type: 'string', enum: [...SIZES] },
    template: { type: 'string', enum: [...TEMPLATE_IDS] },
    path: { type: 'string', enum: [...PATHS] },
    feel: { type: 'string', enum: [...FEELS] },
    pauses: { type: 'array', items: { type: 'number', minimum: 0.05, maximum: 0.95 }, maxItems: MAX_PAUSES },
    texts: { type: 'array', items: { type: 'string', minLength: 1, maxLength: TEXT_MAX }, maxItems: MAX_TEXTS },
  },
  required: ['size', 'template', 'path', 'feel', 'pauses', 'texts'],
  additionalProperties: false,
} as const

// ---------------------------------------------------------------------------------------------------------------------
// >>> LIVE PROVIDER: Google Gemini 3.5 Flash Lite (Gemini API, REST) <<<
//
// On with SETUP_PROVIDER=gemini, or by default when GEMINI_API_KEY is set (a secret in Vercel, never in code).
// Structured output (JSON with the recipe schema), the lowest thinking level, the answer capped at ANSWER_MAX_TOKENS.

export const GEMINI_MODEL_ID = 'gemini-3.5-flash-lite'
export const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL_ID}:generateContent`

/** The generateContent body for a request. */
export function geminiBody(req: SetupRequest) {
  return {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: 'user', parts: [{ text: JSON.stringify(req) }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseJsonSchema: RECIPE_SCHEMA,
      maxOutputTokens: ANSWER_MAX_TOKENS,
      thinkingConfig: { thinkingLevel: 'minimal' },
    },
  }
}

/** The answer's text: every text part of the first candidate, joined. Empty when there is none. */
export function geminiText(data: unknown): string {
  const parts = (data as { candidates?: { content?: { parts?: { text?: unknown; thought?: unknown }[] } }[] })?.candidates?.[0]?.content?.parts
  if (!Array.isArray(parts)) return ''
  return parts.map((p) => (typeof p?.text === 'string' && p.thought !== true ? p.text : '')).join('')
}

export function geminiProvider(key: string | undefined, fetchFn: typeof fetch = fetch): Provider {
  return async (req, signal) => {
    if (!key) throw new Error('GEMINI_API_KEY is not set')
    const res = await fetchFn(GEMINI_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(geminiBody(req)),
      signal,
    })
    if (res.status === 429) throw new ProviderBusy()
    // never echo the response body: it is not ours to log, and an error page could repeat the request
    if (!res.ok) throw new Error(`Gemini answered ${res.status}`)
    return geminiText(await res.json())
  }
}

// <<< END LIVE PROVIDER >>>
// ---------------------------------------------------------------------------------------------------------------------
// >>> SECOND OPTION: Amazon Nova 2 Lite on Amazon Bedrock <<<
//
// Our first choice (Amazon's own model fits the AWS sponsor story), kept ready in case AWS enables Bedrock on the
// account. Turn it on with SETUP_PROVIDER=nova and, in the host's environment (never in code): AWS_ACCESS_KEY_ID,
// AWS_SECRET_ACCESS_KEY (or a role). Then install `@aws-sdk/client-bedrock-runtime` and replace the body of
// `novaProvider` with:
//
//   const client = new BedrockRuntimeClient({ region: NOVA_REGION })
//   const out = await client.send(new ConverseCommand(novaInput(req)), { abortSignal: signal })
//   return out.output?.message?.content?.[0]?.text ?? ''
//
// The answer goes through the same `parseRecipe` check as every provider, so a bad answer can never reach the editor.

export const NOVA_REGION = 'eu-north-1'
export const NOVA_MODEL_ID = 'eu.amazon.nova-2-lite-v1:0'

/** The Bedrock Converse input for a request: model, prompts and the answer cap (R5.2). */
export function novaInput(req: SetupRequest) {
  return {
    modelId: NOVA_MODEL_ID,
    system: [{ text: SYSTEM_PROMPT }],
    messages: [{ role: 'user' as const, content: [{ text: JSON.stringify(req) }] }],
    inferenceConfig: { maxTokens: ANSWER_MAX_TOKENS, temperature: 0.4 },
  }
}

export const novaProvider: Provider = async () => {
  throw new Error('Nova provider is not switched on yet: see the SECOND OPTION in api/setup.ts')
}

// <<< END SECOND OPTION >>>
// ---------------------------------------------------------------------------------------------------------------------

/** Which provider answers: SETUP_PROVIDER when it names one, else Gemini with a key and the mock without. */
export function providerName(env: SetupEnv): ProviderName {
  const asked = env.SETUP_PROVIDER?.trim().toLowerCase()
  if ((PROVIDER_NAMES as readonly string[]).includes(asked ?? '')) return asked as ProviderName
  return env.GEMINI_API_KEY?.trim() ? 'gemini' : 'mock'
}

export function pickProvider(env: SetupEnv, sleep: (ms: number) => Promise<void>, fetchFn: typeof fetch = fetch): Provider {
  const name = providerName(env)
  if (name === 'gemini') return geminiProvider(env.GEMINI_API_KEY?.trim(), fetchFn)
  if (name === 'nova') return novaProvider
  return mockProvider(sleep)
}

/** The recipe in the provider's text: plain JSON, or JSON inside a ```json fence. Null when it is not a valid recipe. */
export function recipeFromText(text: string): Recipe | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text)
  const raw = (fenced?.[1] ?? text).trim()
  try {
    return parseRecipe(JSON.parse(raw))
  } catch {
    return null
  }
}

export interface SetupDeps {
  counts: DailyCounts
  now: () => number
  provider: Provider
  timeoutMs?: number
}

/** The whole server-side job, without HTTP: check, count, ask, check again. */
export async function handleSetup(body: unknown, visitor: string, env: SetupEnv, deps: SetupDeps): Promise<SetupAnswer> {
  const req = parseRequest(body)
  if (!req) return { status: 400, body: { error: 'bad-request' } }
  const took = deps.counts.take(visitor, deps.now(), dailyCap(env))
  if (took !== 'ok') return { status: 429, body: { error: 'limit', scope: took } }
  // on timeout the provider's call is aborted too, so a slow answer never keeps the function running
  const ctrl = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => {
      ctrl.abort()
      resolve('timeout')
    }, deps.timeoutMs ?? PROVIDER_TIMEOUT_MS)
  })
  try {
    const text = await Promise.race([deps.provider(req, ctrl.signal), timeout])
    if (text === 'timeout') return { status: 504, body: { error: 'timeout' } }
    const recipe = recipeFromText(text)
    if (!recipe) return { status: 502, body: { error: 'invalid' } }
    return { status: 200, body: { recipe } }
  } catch (err) {
    if (ctrl.signal.aborted) return { status: 504, body: { error: 'timeout' } }
    if (err instanceof ProviderBusy) return { status: 429, body: { error: 'limit', scope: 'everyone' } }
    return { status: 500, body: { error: 'failed' } }
  } finally {
    clearTimeout(timer)
  }
}

/** Who is asking: the start screen's own id, else the first forwarded address, else one shared key. */
export function visitorKey(headers: Headers): string {
  const own = headers.get('x-dm-visitor')?.trim()
  if (own && /^[\w-]{8,64}$/.test(own)) return `v:${own}`
  const ip = headers.get('x-forwarded-for')?.split(',')[0]?.trim() || headers.get('x-real-ip')?.trim()
  return ip ? `ip:${ip}` : 'unknown'
}

const sharedCounts = new DailyCounts()
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

/** Vercel serverless entry (Web Request -> Response). */
export async function POST(request: Request): Promise<Response> {
  const text = await request.text()
  if (text.length > BODY_MAX) return json(413, { error: 'bad-request' })
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return json(400, { error: 'bad-request' })
  }
  const env: SetupEnv = {
    SETUP_PROVIDER: process.env.SETUP_PROVIDER,
    SETUP_DAILY_CAP: process.env.SETUP_DAILY_CAP,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  }
  const answer = await handleSetup(body, visitorKey(request.headers), env, {
    counts: sharedCounts,
    now: Date.now,
    provider: pickProvider(env, sleep),
  })
  return json(answer.status, answer.body)
}

/** Anything but POST. */
export function GET(): Response {
  return json(405, { error: 'bad-request' })
}
