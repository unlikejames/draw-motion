/**
 * The one server function for AI calls (Spec 5, R4): `POST /api/setup` turns a short prompt into a scene recipe.
 *
 * Every AI call in Draw Motion goes through this file (.kiro/steering/ai-setup.md). Switching provider is a change here plus
 * environment variables: `SETUP_PROVIDER=nova` picks Amazon Nova 2 Lite on Amazon Bedrock (see `novaProvider` below);
 * anything else uses the mock. Keys only ever come from environment variables, never from code.
 *
 * Only the prompt, the size and a "has a photo" flag arrive here. The photo itself never leaves the browser.
 */
import { ANSWER_MAX_TOKENS, PROMPT_MAX, VISITOR_DAILY, cleanPrompt, parseRecipe } from '../src/ai/recipe'
import type { Recipe, RecipeFeel, RecipePath, RecipeSize, RecipeTemplate } from '../src/ai/recipe'

/** The sizes the start screen may send; `custom` keeps the visitor's own size in the browser. */
export const REQUEST_SIZES = ['reel', 'post', 'wide', 'custom'] as const
export type RequestSize = (typeof REQUEST_SIZES)[number]

export interface SetupRequest {
  prompt: string
  size: RequestSize
  hasPhoto: boolean
}

/** What the provider is asked. It answers with text that should be a recipe as JSON. */
export type Provider = (req: SetupRequest) => Promise<string>

export interface SetupEnv {
  /** `nova` for Amazon Nova 2 Lite on Bedrock; anything else (or unset) for the mock. */
  SETUP_PROVIDER?: string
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
  if (has(p, /price|sale|discount|deal|\d\s*off\b|₦|\$|£|€|%/)) return 'price-tag-drop'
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

/** Prices and percentages from the prompt ("₦3,500", "20% off"), plus anything in quotes, at most 3 lines of 30. */
export function mockTexts(prompt: string): string[] {
  const found: string[] = []
  const quoted = prompt.match(/["“”']([^"“”']{1,60})["“”']/g) ?? []
  for (const q of quoted) found.push(q.slice(1, -1))
  const money = prompt.match(/(?:[₦$£€]\s?\d[\d,]*(?:\.\d+)?)|(?:\d+(?:\.\d+)?\s?%(?:\s?off)?)/gi) ?? []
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
// >>> REAL PROVIDER SPOT: Amazon Nova 2 Lite on Amazon Bedrock <<<
//
// Turn it on with SETUP_PROVIDER=nova and, in the host's environment (never in code): AWS_ACCESS_KEY_ID,
// AWS_SECRET_ACCESS_KEY (or a role). Then install `@aws-sdk/client-bedrock-runtime` and replace the body of
// `novaProvider` with:
//
//   const client = new BedrockRuntimeClient({ region: NOVA_REGION })
//   const out = await client.send(new ConverseCommand(novaInput(req)))
//   return out.output?.message?.content?.[0]?.text ?? ''
//
// The answer goes through the same `parseRecipe` check as the mock, so a bad answer can never reach the editor.

export const NOVA_REGION = 'eu-north-1'
export const NOVA_MODEL_ID = 'eu.amazon.nova-2-lite-v1:0'

export const SYSTEM_PROMPT = [
  'You set up a short social video in Draw Motion. Answer with JSON only, no other words.',
  'Keys: size (reel|post|wide), template (blank|product-reveal|price-tag-drop|phone-slide-in|logo-pop),',
  'path (line|arc|circle|spiral), feel (glide|bounce|zip|steady), pauses (0-2 numbers between 0 and 1),',
  `texts (0-3 lines, at most 30 characters each). Use the size you are given. The prompt is at most ${PROMPT_MAX} characters.`,
].join(' ')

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
  throw new Error('Nova provider is not switched on yet: see the REAL PROVIDER SPOT in api/setup.ts')
}

// <<< END REAL PROVIDER SPOT >>>
// ---------------------------------------------------------------------------------------------------------------------

export function pickProvider(env: SetupEnv, sleep: (ms: number) => Promise<void>): Provider {
  return env.SETUP_PROVIDER === 'nova' ? novaProvider : mockProvider(sleep)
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
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), deps.timeoutMs ?? PROVIDER_TIMEOUT_MS)
  })
  try {
    const text = await Promise.race([deps.provider(req), timeout])
    if (text === 'timeout') return { status: 504, body: { error: 'timeout' } }
    const recipe = recipeFromText(text)
    if (!recipe) return { status: 502, body: { error: 'invalid' } }
    return { status: 200, body: { recipe } }
  } catch {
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
  const env: SetupEnv = { SETUP_PROVIDER: process.env.SETUP_PROVIDER, SETUP_DAILY_CAP: process.env.SETUP_DAILY_CAP }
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
