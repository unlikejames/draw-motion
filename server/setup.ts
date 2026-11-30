/**
 * The one server function for AI calls (Spec 5, R4): `POST /api/setup` turns a short prompt into a motion plan the AI designs freely.
 *
 * Every AI call in Draw Motion goes through this file (.kiro/steering/ai-setup.md). Switching provider is a change here plus
 * environment variables. `SETUP_PROVIDER` picks it: `gemini` (Google's Gemini 3.5 Flash Lite, the live one; the default
 * when `GEMINI_API_KEY` is set), `nova` (Amazon Nova 2 Lite on Amazon Bedrock, kept ready as the second option) or `mock`
 * (the default with no key, so local development and tests need nothing). Keys only ever come from environment variables,
 * never from code, logs or tests.
 *
 * Only the prompt, the size and a "has a photo" flag arrive here. The photo itself never leaves the browser.
 */
import { PLAN_MAX_TOKENS, PROMPT_MAX, TIMEOUT_MS, VISITOR_DAILY, cleanPrompt } from '../src/ai/limits'
import { OBJECT_KINDS, OBJECT_SHAPES, PLAN_FEELS, PLAN_SHAPES, conceptGaps, conceptProblems, motionOf, parsePlan } from '../src/ai/plan'
import type { Plan } from '../src/ai/plan'
import { REVEALS } from '../src/engine'
import { designPlan } from './mockDesigner'

/** The sizes the start screen may send; `custom` keeps the visitor's own size in the browser. */
export const REQUEST_SIZES = ['reel', 'post', 'wide', 'custom'] as const
export type RequestSize = (typeof REQUEST_SIZES)[number]

export interface SetupRequest {
  prompt: string
  size: RequestSize
  hasPhoto: boolean
  /**
   * Edit with AI: the current version as its whole plan (JSON, with its concept) or, when it has none, in words, so the
   * prompt is a change to it. At most CONTEXT_MAX characters. Absent for a first set-up.
   */
  context?: string
  /**
   * The seller's product photo as a JPEG of at most 512 px on its longer side, in base64 (no "data:" prefix), so the AI can
   * design around the real product. Only with `hasPhoto`. Sent to Gemini and nowhere else; never stored or logged.
   */
  photo?: string
}

/** The longest "current version" text the server accepts: a whole plan with its concept is about 6,000 characters. */
export const CONTEXT_MAX = 12_000
/** The longest photo (base64 characters) the server accepts: a 512 px JPEG is about 40-120 KB. */
export const PHOTO_MAX = 300_000

/**
 * What the provider is asked. It answers with text that should be a motion plan as JSON. `signal` aborts the call when the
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

/**
 * The provider answered with an error. Carries only what is safe to log: the HTTP status, Google's error status word (such as
 * INVALID_ARGUMENT) and a short message with anything key-shaped taken out. Never the prompt, the photo, the key or the plan.
 */
export class ProviderError extends Error {
  constructor(
    readonly provider: string,
    readonly httpStatus: number,
    readonly code: string,
    readonly detail: string,
    readonly ms?: number,
  ) {
    super(`${provider} ${httpStatus} ${code}`)
    this.name = 'ProviderError'
  }
}

/** Google's error body as a safe, short line: status word and message, no key-like strings, one line, at most 300 characters. */
export function safeProviderDetail(body: unknown): { code: string; detail: string } {
  const e = (body as { error?: { status?: unknown; message?: unknown } } | null)?.error
  const code = typeof e?.status === 'string' && /^[A-Z_]{3,40}$/.test(e.status) ? e.status : 'ERROR'
  const raw = typeof e?.message === 'string' ? e.message : ''
  const detail = raw
    .replace(/AIza[\w-]{20,}/g, '[key]')
    .replace(/\b(?:AKIA|ASIA)[A-Z0-9]{12,}\b/g, '[key]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
  return { code, detail }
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
  /** The Gemini model, to switch in Vercel without a code change (such as `gemini-3.5-flash`). Unset or not a Gemini id: the default. */
  SETUP_MODEL?: string
  /** `minimal`, `low`, `medium` or `high`. Unset or anything else: the default. */
  SETUP_THINKING?: string
}

export type SetupAnswer =
  | { status: 200; body: { plan: Plan; standIn?: true } }
  | { status: 400 | 405 | 413; body: { error: 'bad-request' } }
  | { status: 429; body: { error: 'limit'; scope: 'visitor' | 'everyone' } }
  | { status: 502; body: { error: 'invalid' } }
  | { status: 504; body: { error: 'timeout' } }
  | { status: 500; body: { error: 'failed' } }

/** The provider has this long before the server gives up (the browser gives up a little later, at TIMEOUT_MS). */
export const PROVIDER_TIMEOUT_MS = TIMEOUT_MS - 3_000
/** A plan that disagrees with its concept is asked for again only if the first call took less than this. */
export const RETRY_WITHIN_MS = 8_000
/** Bodies longer than this are refused before parsing. */
export const BODY_MAX = 2_000 + CONTEXT_MAX + PHOTO_MAX + 500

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
  const required = ['prompt', 'size', 'hasPhoto']
  if (!required.every((k) => keys.includes(k)) || !keys.every((k) => required.includes(k) || k === 'context' || k === 'photo')) return null
  const prompt = cleanPrompt(b.prompt)
  if (prompt === null) return null
  if (typeof b.size !== 'string' || !(REQUEST_SIZES as readonly string[]).includes(b.size)) return null
  if (typeof b.hasPhoto !== 'boolean') return null
  const req: SetupRequest = { prompt, size: b.size as RequestSize, hasPhoto: b.hasPhoto }
  if ('context' in b) {
    if (typeof b.context !== 'string' || b.context.length === 0 || b.context.length > CONTEXT_MAX) return null
    req.context = b.context
  }
  if ('photo' in b) {
    // a base64 JPEG, only when the seller attached a photo
    if (b.hasPhoto !== true || typeof b.photo !== 'string' || b.photo.length === 0 || b.photo.length > PHOTO_MAX || !/^[A-Za-z0-9+/]+={0,2}$/.test(b.photo)) return null
    req.photo = b.photo
  }
  return req
}

// ---------------------------------------------------------------------------------------------------------------------
// Mock provider (R4.3): the stand-in designer (api/mockDesigner.ts) composes a plan, after a short delay so the steps can
// animate. It is not an AI and it never picks a template.

/** The pretend plan for a request. Pure, so it can be tested without the delay. */
export function mockPlan(req: SetupRequest): Plan {
  return designPlan(req)
}

/** How long the mock pretends to think. */
export const MOCK_DELAY_MS = 900

export function mockProvider(sleep: (ms: number) => Promise<void>): Provider {
  return async (req) => {
    await sleep(MOCK_DELAY_MS)
    return JSON.stringify(mockPlan(req))
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// The instructions every real provider gets (Gemini and Nova share them). Written as motion principles for a designer who
// has the engine's parts, not as finished examples and not as a list of templates: the model designs freely.

export const SYSTEM_PROMPT = [
  'You are a motion designer. You make a short social video (a Reel, a post or a wide frame) for a small seller in Draw Motion.',
  'Answer with one JSON motion plan only, no other words. You design it yourself from the parts below. There are no templates.',
  '',
  'THE PARTS (the engine)',
  '- The frame is 0-1 across and down. Keep everything inside the safe area: 8% margin on every side, 12% at the bottom of a tall (9:16) frame.',
  '- duration: 3-10 seconds. background: a solid colour or a soft 2-colour gradient (#RRGGBB, angle in degrees).',
  '- paths (1-4): everything moves along a path. shape: line | arc | wave | zigzag | s-curve | circle | spiral | point (a point does not move: use it to place something and hold it). box: x, y, w, h in 0-1 of the frame.',
  '  feel: glide (smooth in and out) | bounce (lands, rebounds a little, settles) | zip (fast start, soft stop) | steady (even). speed 0-100 (0 is a 10 s ride, 100 is 0.2 s). loop, backAndForth, turnWithPath. pauses: up to 2 of {at: 0-1 along the path, seconds: 0.2-3}.',
  '- objects (1-8): each rides one path and starts its ride at its startAt. kind: photo (the seller\'s product photo, only when hasPhoto is true) | text | shape (circle | star | burst | pill | rect).',
  '  startAt and endAt in seconds. enter and exit: none | fade | pop | wipe-left | wipe-up, each with a duration of 0.15-0.8 s. scaleFrom/scaleTo 0.2-3 and opacityFrom/opacityTo 0-1 change over its time on screen.',
  '  text: the words (at most 30 characters, at most 6 words), style {size: the text height in percent of the frame height (4-22), weight 400, 700 or 900 (regular, bold, black), color, maxWidth in percent of the frame width (30-84)}.',
  '  shape and photo: size is the width in percent of the frame width.',
  '',
  'HOW TO THINK (write this in the concept, first)',
  '- personality: one line about the product (a sneaker is energy; a leather bag is calm luxury; a burger is warm and juicy; a phone is precise and modern; a shop opening is a celebration). feeling: the ONE feeling the viewer should have. idea: one sentence. motionIdea: which path idea below (or a new one) carries the hero, and why it fits THIS product. Then beats: 3-4, each {from, to, what, why}, covering the whole duration.',
  '- The single most important fact (the price, the discount, the date) gets the biggest type and the longest hold. Choose paths because of the product, never by habit.',
  '- Then write the plan so it follows the concept: every object starts inside the beat it belongs to, the duration is where the last beat ends, and the hero\'s path is the motionIdea. A plan that does not follow its own concept is wrong.',
  '',
  'PATH IDEAS (inspiration, not templates: mix them, bend them, invent new ones, never copy one whole)',
  '- Swoop in: an arc from the edge that settles with a small overshoot (energy, arrival). Drop and bounce: a vertical line, bounce feel (prices, tags, playful). Orbit: a circle around the product, then rest (premium, "look at this"). Figure-glide: a slow s-curve, glide, long (calm, classy, handmade). Zigzag hype: zigzag, zip, short burst (sales, urgency). Spiral reveal: out of the centre, growing (launches, "new"). Wave float: a gentle slow wave, loop (food, drinks, soft things). Slide-past: a straight line through the frame while text holds (speed, delivery). Hold point: a point for what must not move (a CTA pill, a price stamp).',
  '- MOTION ALONG A PATH IS THE WHOLE POINT. The hero (the photo, or the main text when there is no photo) MUST ride a real moving path (line, arc, wave, zigzag, s-curve, circle or spiral) with a box wide enough to travel (at least 30% of the frame). Use "point" only for what should hold still. At least one moving path with an object on it in every plan.',
  '',
  'RHYTHM',
  '- 5-8 seconds. Do not cut it into equal parts. Hook fast (about 0.6-1.5 s), offer longest (a 2-3 s hold: about 1 second per 3 words plus a beat to land), CTA short and last. Calm moods: fewer moves, long glides, fades. Energetic moods: bounce, zip, pops, more beats.',
  '- Things that arrive together arrive 80-150 ms apart, one after another. Enter fast, settle slow. Never more than about 6 words on screen at once. One hero at a time, a calm solid or soft gradient background, strong contrast between text and background.',
  '- When a photo of the product is attached, look at it: take the colours from the product, place and size the photo by its shape, leave room around it for the words.',
  '',
  'VARIETY',
  '- When the request has "previousMotion" (the last version\'s motionIdea, main path shape and beat lengths), use a different main path shape and a different rhythm, unless the seller asked to keep the motion.',
  '- When the request has a "context", it is the current version: its whole plan as JSON with its concept (or a summary of a scene with no plan). The seller\'s words are then a change to make to it: keep what they did not ask to change (the words, colours, photo, length, beats that are still right), change what they asked, update the concept to match, and answer with the WHOLE new plan.',
  '',
  'WORDS (write like a copywriter)',
  '- 2-4 short on-post lines: a hook (1-3 words that sell the feeling: "Fresh kicks", "Hot off the grill", "Made by hand"), the exact offer ("20% OFF", "$12 each", "This Saturday"), a CTA ("Shop now", "Order now", "See you there", "Link in bio").',
  '- NEVER paste the seller\'s sentence or their instructions ("make it bouncy", "make the price drop in"): "My burgers are $12 each, make the price drop in" becomes "Juicy burgers" and "$12 each". Reuse their prices, percentages, names, places and dates exactly. Do not invent facts, prices or claims. No hashtags, no emojis.',
  `- The seller's words are at most ${PROMPT_MAX} characters. size says the frame: reel (9:16), post (4:5), wide (16:9) or custom.`,
].join('\n')

const NUMBER = { type: 'number' } as const
const reveal = { type: 'string', enum: [...REVEALS] } as const
/** A colour: a plain string (Gemini's schema has no `pattern`); `parsePlan` checks #RRGGBB. */
const COLOUR = { type: 'string', description: '#RRGGBB' } as const
const nullable = <T extends { type: string }>(t: T) => ({ ...t, type: [t.type, 'null'] as [string, 'null'] })

/**
 * The plan as a JSON schema for Gemini's structured output, kept inside what it accepts (checked against
 * https://ai.google.dev/gemini-api/docs/structured-output on 29 Nov): types, enum, properties, required,
 * additionalProperties, items, minItems/maxItems, minimum/maximum. NOT `pattern`, `minLength` or `maxLength` (not enforced or
 * not accepted), and no numeric enum. Every limit that is dropped here stays in the prompt and in `parsePlan` / `repairPlan`,
 * which still check every answer. A schema with many optional fields, big array bounds and long enums can be rejected as too
 * complex (400 INVALID_ARGUMENT), so the optional object fields are required and nullable instead (`stripNulls` removes the
 * nulls before the check), and only the concept's beats keep array bounds.
 */
export const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    // first on purpose: the model writes its idea before the design, and the design follows it
    concept: {
      type: 'object',
      properties: {
        // written first, in this order: who the product is, what the viewer should feel, the path idea and why, then the beats
        personality: { type: 'string', description: 'One line about the product: its personality' },
        feeling: { type: 'string', description: 'The one feeling the viewer should have' },
        motionIdea: { type: 'string', description: 'Which path idea (or a new one) carries the hero, and why it fits this product' },
        idea: { type: 'string', description: 'One sentence, at most 200 characters' },
        beats: {
          type: 'array',
          minItems: 3,
          maxItems: 4,
          items: {
            type: 'object',
            properties: { from: NUMBER, to: NUMBER, what: { type: 'string' }, why: { type: 'string' } },
            required: ['from', 'to', 'what', 'why'],
            additionalProperties: false,
          },
        },
      },
      required: ['personality', 'feeling', 'motionIdea', 'idea', 'beats'],
      additionalProperties: false,
    },
    duration: { type: 'number', description: 'Seconds, 3 to 10' },
    background: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['solid', 'gradient'] },
        colors: { type: 'array', items: COLOUR, description: 'One colour, or two for a gradient' },
        angle: NUMBER,
      },
      required: ['type', 'colors', 'angle'],
      additionalProperties: false,
    },
    paths: {
      type: 'array',
      description: '1 to 4 paths',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'A short name without spaces, such as hero' },
          shape: { type: 'string', enum: [...PLAN_SHAPES] },
          box: { type: 'object', properties: { x: NUMBER, y: NUMBER, w: NUMBER, h: NUMBER }, required: ['x', 'y', 'w', 'h'], additionalProperties: false },
          feel: { type: 'string', enum: [...PLAN_FEELS] },
          speed: NUMBER,
          loop: { type: 'boolean' },
          backAndForth: { type: 'boolean' },
          turnWithPath: { type: 'boolean' },
          pauses: { type: 'array', description: 'At most 2', items: { type: 'object', properties: { at: NUMBER, seconds: NUMBER }, required: ['at', 'seconds'], additionalProperties: false } },
        },
        required: ['id', 'shape', 'box', 'feel', 'speed', 'loop', 'backAndForth', 'turnWithPath', 'pauses'],
        additionalProperties: false,
      },
    },
    objects: {
      type: 'array',
      description: '1 to 8 objects',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: [...OBJECT_KINDS] },
          pathId: { type: 'string' },
          text: nullable({ type: 'string' }),
          style: {
            type: ['object', 'null'],
            properties: {
              size: NUMBER,
              weight: { type: 'integer', description: '400 (regular), 700 (bold) or 900 (black)' },
              color: COLOUR,
              maxWidth: NUMBER,
            },
            required: ['size', 'weight', 'color', 'maxWidth'],
            additionalProperties: false,
          },
          shape: { type: ['string', 'null'], enum: [...OBJECT_SHAPES, null] },
          color: nullable(COLOUR),
          size: nullable(NUMBER),
          startAt: NUMBER,
          endAt: NUMBER,
          enter: reveal,
          enterDuration: NUMBER,
          exit: reveal,
          exitDuration: NUMBER,
          scaleFrom: NUMBER,
          scaleTo: NUMBER,
          opacityFrom: NUMBER,
          opacityTo: NUMBER,
        },
        required: ['kind', 'pathId', 'text', 'style', 'shape', 'color', 'size', 'startAt', 'endAt', 'enter', 'enterDuration', 'exit', 'exitDuration', 'scaleFrom', 'scaleTo', 'opacityFrom', 'opacityTo'],
        additionalProperties: false,
      },
    },
  },
  required: ['concept', 'duration', 'background', 'paths', 'objects'],
  additionalProperties: false,
} as const

/** An answer with its `null` values taken out: a field the model left "null" is a field it left out. */
export function stripNulls(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripNulls)
  if (typeof value === 'object' && value !== null) return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null).map(([k, v]) => [k, stripNulls(v)]))
  return value
}

// ---------------------------------------------------------------------------------------------------------------------
// >>> LIVE PROVIDER: Google Gemini 3.5 Flash (Gemini API, REST) <<<
//
// On with SETUP_PROVIDER=gemini, or by default when GEMINI_API_KEY is set (a secret in Vercel, never in code).
// Structured output (JSON with the plan schema, the concept first), medium thinking, the product photo as a small JPEG.
// The model and the thinking level come from SETUP_MODEL and SETUP_THINKING (Vercel environment), else these defaults.

/** The default model. Flash was too slow on the free tier (27 s timeouts, 29 Nov); Flash Lite with medium thinking is far faster. */
export const GEMINI_MODEL_ID = 'gemini-3.5-flash-lite'
export const THINKING_LEVELS = ['minimal', 'low', 'medium', 'high'] as const
export type ThinkingLevel = (typeof THINKING_LEVELS)[number]
/** The default thinking level: minimal (none), low, medium or high. */
export const GEMINI_THINKING: ThinkingLevel = 'medium'

export interface GeminiConfig {
  model: string
  thinking: ThinkingLevel
}

/** The model and thinking level to use: the environment's when it is a Gemini id and a known level, else the defaults. */
export function geminiConfig(env: Pick<SetupEnv, 'SETUP_MODEL' | 'SETUP_THINKING'>): GeminiConfig {
  const model = env.SETUP_MODEL?.trim().toLowerCase() ?? ''
  const level = env.SETUP_THINKING?.trim().toLowerCase() ?? ''
  return {
    // the id goes into the request URL, so it must look like a Gemini model id and nothing else
    model: /^gemini-[a-z0-9][a-z0-9.-]{1,38}$/.test(model) ? model : GEMINI_MODEL_ID,
    thinking: (THINKING_LEVELS as readonly string[]).includes(level) ? (level as ThinkingLevel) : GEMINI_THINKING,
  }
}

/** "gemini-3.5-flash-lite thinking medium", for the log. */
export const configLabel = (c: GeminiConfig): string => `${c.model} thinking ${c.thinking}`
/**
 * The most Gemini may write, thinking included (thinking tokens count against it): medium thinking is a few thousand tokens
 * and the plan itself about PLAN_MAX_TOKENS.
 */
export const GEMINI_MAX_OUTPUT_TOKENS = PLAN_MAX_TOKENS + 8_000
export const geminiUrl = (model: string): string => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
/** The URL of the default model. */
export const GEMINI_URL = geminiUrl(GEMINI_MODEL_ID)

/**
 * What the last version did, for the variety rule: its motionIdea, the shape its hero rides and the length of each beat. Read
 * from the request's `context` when that is a plan; null for a first set-up or a scene that came from no plan.
 */
export function previousMotion(context: string | undefined): ReturnType<typeof motionOf> | null {
  if (!context) return null
  try {
    const plan = parsePlan(stripNulls(JSON.parse(context)))
    return plan ? motionOf(plan) : null
  } catch {
    return null
  }
}

/** The generateContent body for a request. */
export function geminiBody(req: SetupRequest, thinking: ThinkingLevel = GEMINI_THINKING) {
  const { photo, ...ask } = req
  // the words as JSON, then the photo as its own part (never inside the JSON text)
  const previous = previousMotion(ask.context)
  const parts: ({ text: string } | { inlineData: { mimeType: 'image/jpeg'; data: string } })[] = [{ text: JSON.stringify(previous ? { ...ask, previousMotion: previous } : ask) }]
  if (photo) parts.push({ inlineData: { mimeType: 'image/jpeg', data: photo } })
  return {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseJsonSchema: PLAN_SCHEMA,
      maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS,
      // "minimal" is no thinking. The level is SETUP_THINKING; Flash with medium or low took 25-27 s on the free tier (29 Nov)
      thinkingConfig: { thinkingLevel: thinking },
    },
  }
}

/** The answer's text: every text part of the first candidate, joined. Empty when there is none. */
export function geminiText(data: unknown): string {
  const parts = (data as { candidates?: { content?: { parts?: { text?: unknown; thought?: unknown }[] } }[] })?.candidates?.[0]?.content?.parts
  if (!Array.isArray(parts)) return ''
  return parts.map((p) => (typeof p?.text === 'string' && p.thought !== true ? p.text : '')).join('')
}

export function geminiProvider(key: string | undefined, fetchFn: typeof fetch = fetch, log: (line: string) => void = (line) => console.error(line), clock: () => number = Date.now, config: GeminiConfig = { model: GEMINI_MODEL_ID, thinking: GEMINI_THINKING }): Provider {
  return async (req, signal) => {
    if (!key) throw new Error('GEMINI_API_KEY is not set')
    const started = clock()
    const res = await fetchFn(geminiUrl(config.model), {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(geminiBody(req, config.thinking)),
      signal,
    })
    if (res.status === 429) throw new ProviderBusy()
    if (!res.ok) {
      // only Google's status word and a short, key-stripped message are kept (see ProviderError); never the whole body
      const { code, detail } = safeProviderDetail(await res.json().catch(() => null))
      throw new ProviderError('gemini', res.status, code, detail, clock() - started)
    }
    const data = await res.json()
    // one line per call: model, thinking level, how long Gemini took, and why it stopped (STOP, MAX_TOKENS ...). No content.
    const finish = (data as { candidates?: { finishReason?: unknown }[] })?.candidates?.[0]?.finishReason
    const why = typeof finish === 'string' && /^[A-Z_]{3,40}$/.test(finish) ? finish : 'none'
    log(`[setup] ${configLabel(config)} ${clock() - started} ms finish ${why}`)
    return geminiText(data)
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
// The answer goes through the same `parsePlan` check as every provider, so a bad answer can never reach the editor.

export const NOVA_REGION = 'eu-north-1'
export const NOVA_MODEL_ID = 'eu.amazon.nova-2-lite-v1:0'

/** The Bedrock Converse input for a request: model, prompts and the answer cap (R5.2). */
export function novaInput(req: SetupRequest) {
  return {
    modelId: NOVA_MODEL_ID,
    system: [{ text: SYSTEM_PROMPT }],
    messages: [{ role: 'user' as const, content: [{ text: JSON.stringify({ ...req, photo: undefined }) }] }],
    inferenceConfig: { maxTokens: PLAN_MAX_TOKENS, temperature: 0.4 },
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
  if (name === 'gemini') return geminiProvider(env.GEMINI_API_KEY?.trim(), fetchFn, undefined, undefined, geminiConfig(env))
  if (name === 'nova') return novaProvider
  return mockProvider(sleep)
}

/** The plan in the provider's text: plain JSON, or JSON inside a ```json fence. Null when it is not a structurally valid plan. */
export function planFromText(text: string): Plan | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text)
  const raw = (fenced?.[1] ?? text).trim()
  try {
    return parsePlan(stripNulls(JSON.parse(raw)))
  } catch {
    return null
  }
}

export interface SetupDeps {
  counts: DailyCounts
  now: () => number
  provider: Provider
  timeoutMs?: number
  /** What the timing line names ("gemini-3.5-flash-lite thinking medium"): needed on a timeout, when the provider cannot log. */
  label?: string
  /** Where the one safe failure line goes (default: the server log). */
  log?: (line: string) => void
  /** True when the provider is the stand-in designer (not an AI): the answer says so, so the editor can show a label. */
  standIn?: boolean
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
      // the provider cannot log an answer it never got, and the function may freeze once we reply: log the timeout here
      ;(deps.log ?? ((line: string) => console.error(line)))(`[setup] ${deps.label ?? 'provider'} ${deps.timeoutMs ?? PROVIDER_TIMEOUT_MS} ms aborted`)
      ctrl.abort()
      resolve('timeout')
    }, deps.timeoutMs ?? PROVIDER_TIMEOUT_MS)
  })
  try {
    // the answer must be a structurally valid plan; if it cannot be read at all, ask once more, then give up (never a template).
    // The browser repairs the plan against the real frame (size, photo) before it is drawn.
    const started = deps.now()
    for (let attempt = 0; attempt < 2; attempt++) {
      const text = await Promise.race([deps.provider(req, ctrl.signal), timeout])
      if (text === 'timeout') return { status: 504, body: { error: 'timeout' } }
      const plan = planFromText(text)
      // a plan whose timing does not follow its own concept gets one more try only when the first call was quick (under 8 s):
      // a second slow call would double the wait. Otherwise the answer is taken and the repair stretches the beats to the
      // objects, so a slightly untidy design never becomes an error
      const quick = deps.now() - started < RETRY_WITHIN_MS
      if (plan && (attempt === 1 || !quick || (conceptProblems(plan).length === 0 && conceptGaps(plan).length === 0))) return { status: 200, body: deps.standIn ? { plan, standIn: true } : { plan } }
    }
    (deps.log ?? ((line: string) => console.error(line)))('[setup] the provider answered, but not with a usable plan')
    return { status: 502, body: { error: 'invalid' } }
  } catch (err) {
    if (ctrl.signal.aborted) return { status: 504, body: { error: 'timeout' } }
    if (err instanceof ProviderBusy) return { status: 429, body: { error: 'limit', scope: 'everyone' } }
    // one safe line so a failing provider can be seen in the host's log: status and Google's message, nothing of the request
    const log = deps.log ?? ((line: string) => console.error(line))
    if (err instanceof ProviderError) log(`[setup] ${err.provider} ${err.httpStatus} ${err.code}${err.ms === undefined ? '' : ` (${err.ms} ms)`}${err.detail ? `: ${err.detail}` : ''}`)
    else log(`[setup] provider failed: ${err instanceof Error ? err.name : 'unknown'}`)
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
    SETUP_MODEL: process.env.SETUP_MODEL,
    SETUP_THINKING: process.env.SETUP_THINKING,
  }
  const answer = await handleSetup(body, visitorKey(request.headers), env, {
    counts: sharedCounts,
    now: Date.now,
    provider: pickProvider(env, sleep),
    standIn: providerName(env) === 'mock',
    label: configLabel(geminiConfig(env)),
  })
  return json(answer.status, answer.body)
}

/** Anything but POST. */
export function GET(): Response {
  return json(405, { error: 'bad-request' })
}
