/**
 * The stand-in designer used when there is no AI key (local development, tests, a preview without a secret). It is not an
 * AI and it is not a template picker: it composes a motion plan from the engine's own parts by the same principles the real
 * model is given (docs/design/ai-motion-brain.md): four beats (hook, hero, offer, call to action), big type, few words,
 * staggered arrivals. It takes every text from the seller's own words. Pure and deterministic.
 */
import { parsePlan } from '../src/ai/plan'
import type { Plan, PlanObject, PlanPath } from '../src/ai/plan'
import type { Reveal } from '../src/engine'

export interface DesignRequest {
  prompt: string
  size: 'reel' | 'post' | 'wide' | 'custom'
  hasPhoto: boolean
  /** Edit with AI: the current version, as its plan in JSON or a summary of the scene. */
  context?: string
}

const has = (text: string, words: RegExp): boolean => words.test(text)

interface Mood {
  background: Plan['background']
  ink: string
  accent: string
  feel: PlanPath['feel']
  speed: number
  duration: number
  /** The enter used for the big lines. */
  enter: Reveal
  cta: string
}

/** A look and a tempo for the kind of business and the mood of the words. Colours are the designer's choice, never the seller's. */
export function moodOf(prompt: string): Mood {
  const p = prompt.toLowerCase()
  const slow = has(p, /slow|classy|elegant|calm|luxur|soft|gentle/)
  const playful = has(p, /bounc|playful|fun\b|exciting|excited|party/)
  const base = { feel: slow ? ('glide' as const) : playful ? ('bounce' as const) : ('zip' as const), speed: slow ? 35 : playful ? 70 : 65, duration: slow ? 8 : 6, enter: slow ? ('fade' as const) : ('wipe-up' as const) }
  if (has(p, /burger|pizza|taco|food|restaurant|grill|fries|chicken/)) return { ...base, background: { type: 'gradient', colors: ['#7C2D12', '#1C1917'], angle: 160 }, ink: '#FFFFFF', accent: '#FBBF24', cta: 'Order now' }
  if (has(p, /coffee|cafe|café|espresso|latte|tea\b|happy hour/)) return { ...base, background: { type: 'solid', colors: ['#2B1B12'], angle: 0 }, ink: '#FFFFFF', accent: '#F59E0B', cta: 'Come by' }
  if (has(p, /skin|serum|beauty|cream|makeup|cosmetic|glow/)) return { ...base, background: { type: 'gradient', colors: ['#FDF2F8', '#FBCFE8'], angle: 160 }, ink: '#500724', accent: '#DB2777', cta: 'Shop now' }
  if (has(p, /yoga|fitness|gym|\bclass\b|studio|wellness/)) return { ...base, background: { type: 'solid', colors: ['#ECFDF5'], angle: 0 }, ink: '#064E3B', accent: '#10B981', cta: 'Book now' }
  if (has(p, /bag|leather|handmade|craft|jewel|candle/)) return { ...base, background: { type: 'solid', colors: ['#F5EBDD'], angle: 0 }, ink: '#2B1B12', accent: '#B45309', cta: 'Shop now' }
  if (has(p, /shop|store|opening|open\b|launch/)) return { ...base, background: { type: 'gradient', colors: ['#4C1D95', '#1E1B4B'], angle: 150 }, ink: '#FFFFFF', accent: '#F472B6', cta: 'Visit us' }
  if (has(p, /phone|case|accessor|tech|gadget/)) return { ...base, background: { type: 'solid', colors: ['#0F172A'], angle: 0 }, ink: '#FFFFFF', accent: '#38BDF8', cta: 'Shop now' }
  return { ...base, background: { type: 'gradient', colors: ['#312E81', '#1C1917'], angle: 160 }, ink: '#FFFFFF', accent: '#A78BFA', cta: 'Shop now' }
}

const STOP = new Set(['make', 'a', 'an', 'the', 'reel', 'video', 'post', 'for', 'my', 'our', 'your', 'show', 'off', 'this', 'that', 'new', 'make', 'it', 'me', 'please', 'and', 'with', 'of', 'to', 'in', 'at', 'is', 'are', 'we', "we're", 'bouncy', 'slow', 'classy', 'fast', 'exciting', 'week', 'saturday', 'sunday', 'today', 'opening', 'price', 'drop', 'each', 'free', 'first', 'session', 'happy', 'hour', 'launch', 'off', 'just', 'now'])
const NOUNS = /\b(sneakers?|shoes?|burgers?|shop|store|bags?|serum|coffee|cafe|café|phone cases?|cases?|yoga class|class|candles?|jewelry|dress(?:es)?|pizza|cake|bakery|salon|studio|skincare|pastries)\b/i

/** The product, in the seller's words: the noun and up to two plain words before it ("handmade leather bags"). */
export function productOf(prompt: string): string | null {
  const m = NOUNS.exec(prompt)
  if (!m) return null
  const before = prompt.slice(0, m.index).split(/[\s,]+/).filter(Boolean)
  const keep: string[] = []
  for (let k = before.length - 1; k >= 0 && keep.length < 2; k--) {
    const w = before[k] ?? ''
    if (STOP.has(w.toLowerCase()) || /[$%\d]/.test(w)) break
    keep.unshift(w)
  }
  return [...keep, m[0]].join(' ').replace(/\s+/g, ' ').trim()
}

/** The offer in the seller's words: a price, a percentage, "2 for $25", a time, or "free …". */
export function offersOf(prompt: string): string[] {
  const found: string[] = []
  const add = (t: string | undefined) => {
    const v = t?.replace(/\s+/g, ' ').trim()
    if (v && !found.some((f) => f.toLowerCase() === v.toLowerCase())) found.push(v)
  }
  for (const m of prompt.matchAll(/\d+\s*for\s*[$€£]?\s?\d[\d,.]*/gi)) add(m[0])
  for (const m of prompt.matchAll(/\d+(?:\.\d+)?\s?%\s*off/gi)) add(m[0])
  for (const m of prompt.matchAll(/[$€£]\s?\d[\d,]*(?:\.\d+)?(?:\s*each)?/gi)) if (!found.some((f) => f.includes(m[0].trim()))) add(m[0])
  for (const m of prompt.matchAll(/\d{1,2}(?::\d{2})?\s?(?:-|to|–)\s?\d{1,2}(?::\d{2})?\s?(?:am|pm)?/gi)) add(m[0])
  for (const m of prompt.matchAll(/free\s+[a-z]+(?:\s+[a-z]+)?/gi)) add(m[0])
  for (const m of prompt.matchAll(/this\s+(?:saturday|sunday|friday|week|weekend)/gi)) add(m[0])
  return found.slice(0, 3)
}

const title = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

/** Quoted words win; else the product; else the first words of the prompt that are not instructions. */
export function hookOf(prompt: string): string {
  const quoted = /["“]([^"”]{1,30})["”]/.exec(prompt)?.[1]
  if (quoted) return quoted
  const product = productOf(prompt)
  if (product) return title(product)
  const words = prompt.split(/\s+/).filter((w) => !STOP.has(w.toLowerCase()) && !/[$%\d]/.test(w))
  return title(words.slice(0, 3).join(' ')) || 'New'
}

const base = (o: Partial<PlanObject> & Pick<PlanObject, 'kind' | 'pathId' | 'startAt' | 'endAt'>): PlanObject => ({
  enter: 'none',
  enterDuration: 0.4,
  exit: 'none',
  exitDuration: 0.3,
  scaleFrom: 1,
  scaleTo: 1,
  opacityFrom: 1,
  opacityTo: 1,
  ...o,
})

const point = (id: string, y: number): PlanPath => ({ id, shape: 'point', box: { x: 0.5, y, w: 0, h: 0 }, feel: 'glide', speed: 50, loop: false, backAndForth: false, turnWithPath: false, pauses: [] })

const clampN = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/**
 * A change to a plan, as the stand-in understands it: slower or faster, longer or shorter, bigger or smaller words, a
 * bouncier or calmer feel, another colour. Everything else stays as it was. Only a handful of plain words are known; the real
 * model understands any change.
 */
export function changePlan(base: Plan, prompt: string): Plan {
  const p = prompt.toLowerCase()
  const plan: Plan = JSON.parse(JSON.stringify(base))
  const slower = has(p, /slow|calm|gentle|relax/)
  const faster = has(p, /fast|quick|snappy|speed/)
  if (slower || faster) for (const path of plan.paths) path.speed = clampN(path.speed + (slower ? -25 : 25), 0, 100)
  if (has(p, /longer|more time/)) plan.duration = clampN(plan.duration + 2, 3, 10)
  if (has(p, /shorter|less time/)) plan.duration = clampN(plan.duration - 2, 3, 10)
  if (has(p, /bounc|playful/)) for (const path of plan.paths) path.feel = 'bounce'
  if (has(p, /smooth|glide|classy/)) for (const path of plan.paths) path.feel = 'glide'
  const bigger = has(p, /bigger|larger|\bbig\b|more visible/)
  const smaller = has(p, /smaller|tiny|less loud/)
  if (bigger || smaller) {
    const wantsPrice = has(p, /price|offer|%|\$|discount/)
    const prices = plan.objects.filter((o) => o.kind === 'text' && /[$%\d]/.test(o.text ?? ''))
    for (const o of plan.objects) {
      if (o.kind !== 'text' || !o.style) continue
      if (wantsPrice && !prices.includes(o)) continue
      o.style.size = clampN(o.style.size * (bigger ? 1.3 : 0.75), 4, 22)
    }
  }
  const colour = /\b(red|orange|yellow|green|blue|purple|pink|black|white)\b/.exec(p)?.[1]
  if (colour || has(p, /brand colou?r/)) {
    const hexOf: Record<string, string> = { red: '#DC2626', orange: '#EA580C', yellow: '#FBBF24', green: '#16A34A', blue: '#2563EB', purple: '#7C3AED', pink: '#DB2777', black: '#111111', white: '#F8FAFC' }
    const accent = hexOf[colour ?? 'purple'] ?? '#7C3AED'
    plan.background = { type: 'solid', colors: [accent], angle: 0 }
  }
  return plan
}

/** Words in quotes in a scene summary (the texts a scene has), so a change keeps the seller's own words. */
function quotedWords(context: string): string[] {
  return [...context.matchAll(/“([^”]{1,30})”/g)].map((m) => m[1] ?? '').filter(Boolean)
}

interface Idea {
  shape: PlanPath['shape']
  personality: string
  feeling: string
  motionIdea: string
}

/** The path idea for a mood: not one habit for everything (a drop for a playful brief, a long glide for a calm one, a wave for food). */
export function ideaOf(mood: Mood, prompt: string, hasPhoto: boolean): Idea {
  const p = prompt.toLowerCase()
  const thing = hasPhoto ? 'the product' : 'the shape'
  if (has(p, /burger|pizza|taco|food|restaurant|grill|fries|chicken|coffee|cafe|café|tea\b/)) return { shape: 'wave', personality: 'Warm and juicy.', feeling: 'Hunger, a little comfort.', motionIdea: `Wave float: ${thing} drifts on a slow wave, like steam, because food should feel warm and alive.` }
  if (mood.feel === 'glide') return { shape: 's-curve', personality: 'Calm and well made.', feeling: 'Quiet confidence.', motionIdea: `Figure-glide: ${thing} glides along a slow s-curve, because calm, handmade things should never rush.` }
  if (mood.feel === 'bounce') return { shape: 'line', personality: 'Playful and full of energy.', feeling: 'A smile, and a reason to tap.', motionIdea: `Drop and bounce: ${thing} drops in on a vertical line and bounces, because a playful brief should land with a bounce.` }
  if (has(p, /shop|store|opening|open\b|launch/)) return { shape: 'spiral', personality: 'A celebration.', feeling: 'Excitement: something new is here.', motionIdea: `Spiral reveal: ${thing} comes out of the centre on a spiral, because a launch should feel like a reveal.` }
  return { shape: 'arc', personality: 'Sharp and modern.', feeling: 'Energy and arrival.', motionIdea: `Swoop in: ${thing} arrives on an arc and settles, because a quick brief wants a confident entrance.` }
}

/** The plan for a request: the beats of a short social ad told with the engine's parts; with a `context`, a change to it. */
export function designPlan(req: DesignRequest & { context?: string }): Plan {
  if (req.context) {
    try {
      const parsed = parsePlan(JSON.parse(req.context))
      if (parsed) return changePlan(parsed, req.prompt)
    } catch {
      // a scene summary, not a plan: design again from the same words plus the change
    }
    const words = quotedWords(req.context)
    return designPlan({ ...req, context: undefined, prompt: `${words.map((w) => `“${w}”`).join(' ')} ${req.prompt}`.trim() })
  }
  const mood = moodOf(req.prompt)
  const wide = req.size === 'wide'
  const offers = offersOf(req.prompt)
  const hook = hookOf(req.prompt)
  const d = mood.duration
  const style = (size: number, color: string, weight: 700 | 900 = 900) => ({ size, weight, color, maxWidth: wide ? 70 : 80 })
  const rise = wide ? 0.42 : 0.5
  const r1 = (v: number) => Math.round(v * 10) / 10
  const first = offers[0]
  const second = offers[1]
  // the rhythm follows the mood and the words (not equal thirds): a playful or quick brief has a snappy hook and a long hold on
  // the offer; a calm one gives the hook more room; more to read on the offer means a longer hold; the call to action is short
  const calm = mood.feel === 'glide'
  const hookEnd = r1(d * (calm ? 0.3 : mood.feel === 'bounce' ? 0.17 : 0.22))
  const offerStart = r1(d * (calm ? 0.5 : 0.4))
  const ctaStart = r1(d * (second ? 0.8 : 0.84))
  const hookWords = hook.split(/\s+/).length
  const hookOut = r1(Math.max(hookEnd + 0.4, Math.min(offerStart, 0.2 + hookWords * 0.5 + 0.6)))

  // the hero always rides a real moving path chosen for the product's mood (docs/design/motion-playbook.md); only the price and
  // the call to action hold still
  const idea = ideaOf(mood, req.prompt, req.hasPhoto)
  const heroBox = idea.shape === 'line' ? { x: 0.5, y: 0.3, w: 0, h: 0.34 } : wide ? { x: 0.32, y: 0.46, w: 0.36, h: 0.1 } : { x: 0.31, y: rise - 0.06, w: 0.38, h: 0.1 }
  const paths: PlanPath[] = [
    point('hook', wide ? 0.2 : 0.17),
    { id: 'hero', shape: idea.shape, box: heroBox, feel: mood.feel, speed: mood.speed, loop: idea.shape === 'wave', backAndForth: false, turnWithPath: false, pauses: [{ at: 0.92, seconds: 0.6 }] },
    point('offer', wide ? 0.78 : 0.76),
    point('cta', wide ? 0.88 : 0.88),
  ]

  const objects: PlanObject[] = []
  // beat 1: the hook, big and short, and gone early
  objects.push(base({ kind: 'text', pathId: 'hook', text: hook.toUpperCase(), style: style(wide ? 11 : 8.5, mood.ink), startAt: 0.2, endAt: hookOut, enter: mood.enter, enterDuration: 0.45, exit: 'fade', exitDuration: 0.3 }))
  // beat 2: the hero (the seller's photo, or a bold shape standing in for it) rides its path, arriving just after the hook
  const heroIn = r1(Math.min(0.5, hookEnd))
  if (req.hasPhoto) objects.push(base({ kind: 'photo', pathId: 'hero', size: wide ? 34 : 56, startAt: heroIn, endAt: d, enter: has(req.prompt.toLowerCase(), /bounc|playful/) ? 'pop' : 'fade', enterDuration: 0.55, scaleFrom: 0.9, scaleTo: 1.05 }))
  else objects.push(base({ kind: 'shape', pathId: 'hero', shape: 'burst', color: mood.accent, size: wide ? 26 : 48, startAt: heroIn, endAt: d, enter: 'pop', enterDuration: 0.55, scaleFrom: 0.9, scaleTo: 1.05 }))
  // beat 3: the offer, as big as the frame allows, with the longest hold
  const offerEnd = r1(ctaStart + 0.2)
  if (first) objects.push(base({ kind: 'text', pathId: 'offer', text: first.toUpperCase(), style: style(first.length > 9 ? (wide ? 8 : 7) : wide ? 11 : 9, mood.accent), startAt: offerStart, endAt: offerEnd, enter: 'pop', enterDuration: 0.4, exit: 'fade', exitDuration: 0.3 }))
  if (second) objects.push(base({ kind: 'text', pathId: 'offer', text: second, style: style(wide ? 8 : 7, mood.ink, 700), startAt: r1(offerStart + 0.6), endAt: offerEnd, enter: 'fade', enterDuration: 0.4, exit: 'fade', exitDuration: 0.3 }))
  // beat 4: the call to action, on a pill, short and last
  objects.push(base({ kind: 'shape', pathId: 'cta', shape: 'pill', color: mood.accent, size: wide ? 22 : 46, startAt: ctaStart, endAt: d, enter: 'pop', enterDuration: 0.4 }))
  objects.push(base({ kind: 'text', pathId: 'cta', text: mood.cta, style: style(wide ? 6 : 5, '#000000', 900), startAt: r1(ctaStart + 0.15), endAt: d, enter: 'fade', enterDuration: 0.3 }))

  // the concept the stand-in writes first (fixed words, not thinking): the beats it just built, so plan and concept agree
  const concept = {
    personality: idea.personality,
    feeling: idea.feeling,
    motionIdea: idea.motionIdea,
    idea: `Hook with "${hook}", show the ${req.hasPhoto ? 'product' : 'shape'} moving as the hero, hold the offer, end on a quick call to action.`,
    beats: [
      { from: 0, to: hookEnd, what: 'The hook arrives, big and short', why: 'It stops the scroll' },
      { from: hookEnd, to: offerStart, what: 'The hero rides in along its path', why: 'The product, moving' },
      { from: offerStart, to: ctaStart, what: 'The offer lands and holds', why: 'Time to read the numbers' },
      { from: ctaStart, to: d, what: 'The call to action pops in', why: 'Tell them what to do next' },
    ],
  }
  return { concept, duration: d, background: mood.background, paths, objects }
}
