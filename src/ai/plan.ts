/**
 * The motion plan the AI designs (docs/design/ai-motion-brain.md): not a pick from templates but a free design built from
 * the engine's own parts. This file holds the plan's shape, the one strict check used by the browser and the server
 * (`parsePlan`), and the repair that turns any structurally valid plan into one that is safe to draw (`repairPlan`).
 * Plain data and pure functions only.
 */
import { REVEALS } from '../engine'
import type { Reveal } from '../engine'
import { contrast, luminance, parseHex } from '../editor/colour'

export const PLAN_SHAPES = ['line', 'arc', 'wave', 'zigzag', 's-curve', 'circle', 'spiral', 'point'] as const
export const PLAN_FEELS = ['glide', 'bounce', 'zip', 'steady'] as const
export const OBJECT_KINDS = ['photo', 'text', 'shape'] as const
export const OBJECT_SHAPES = ['circle', 'star', 'burst', 'pill', 'rect'] as const
export const TEXT_WEIGHTS = [400, 700, 900] as const

export type PlanShape = (typeof PLAN_SHAPES)[number]
export type PlanFeel = (typeof PLAN_FEELS)[number]
export type ObjectKind = (typeof OBJECT_KINDS)[number]
export type ObjectShape = (typeof OBJECT_SHAPES)[number]

/** Limits shared by the browser, the server and the repair. */
export const LIMITS = {
  duration: [3, 10],
  paths: [1, 4],
  objects: [1, 8],
  pausesPerPath: 2,
  pauseSeconds: [0.2, 3],
  revealSeconds: [0.15, 0.8],
  scale: [0.2, 3],
  textChars: 30,
  /** Text height as a share of the frame's height, in percent. */
  textSize: [4, 22],
  /** The widest a text line may be, as a share of the frame's width, in percent. */
  textWidth: [30, 84],
  /** Words on screen at the same moment. */
  wordsOnScreen: 6,
  /** The least time a line stays: about 1 s per 3 words, and never under this. */
  holdMin: 0.8,
  /** WCAG contrast between a text and the background. */
  contrast: 4.5,
  /** Safe area: the margin on every side, and at the bottom of a tall frame, as a share of the frame. */
  margin: 0.08,
  marginBottomTall: 0.12,
} as const

export interface PlanBackground {
  type: 'solid' | 'gradient'
  /** 1 or 2 colours as #RRGGBB. */
  colors: string[]
  /** Degrees, CSS meaning; used by a gradient. */
  angle: number
}

/** A rectangle in 0-1 of the frame. */
export interface PlanBox {
  x: number
  y: number
  w: number
  h: number
}

export interface PlanPause {
  /** 0-1 along the path. */
  at: number
  seconds: number
}

export interface PlanPath {
  id: string
  shape: PlanShape
  box: PlanBox
  feel: PlanFeel
  /** 0-100 */
  speed: number
  loop: boolean
  backAndForth: boolean
  turnWithPath: boolean
  pauses: PlanPause[]
}

export interface PlanTextStyle {
  /** The text's height, in percent of the frame's height. */
  size: number
  weight: 400 | 700 | 900
  color: string
  /** The widest a line gets, in percent of the frame's width; it wraps beyond it. */
  maxWidth: number
}

export interface PlanObject {
  kind: ObjectKind
  pathId: string
  text?: string
  style?: PlanTextStyle
  shape?: ObjectShape
  color?: string
  /** A shape's or a photo's width, in percent of the frame's width. */
  size?: number
  startAt: number
  endAt: number
  enter: Reveal
  enterDuration: number
  exit: Reveal
  exitDuration: number
  scaleFrom: number
  scaleTo: number
  opacityFrom: number
  opacityTo: number
}

/** One beat of the concept: a stretch of the video, what happens in it and why. */
export interface PlanBeat {
  /** Seconds, on the scene's clock. */
  from: number
  to: number
  what: string
  why: string
}

/**
 * The idea the AI wrote down before it designed anything (the first field of the plan): one sentence, and 3-4 beats that
 * say what happens when and why. The objects' times follow the beats. Kept in the version, so Edit with AI can build on it.
 */
export interface PlanConcept {
  idea: string
  /** One line about the product: its personality ("a sneaker is energy; a leather bag is calm luxury"). Written first. */
  personality?: string
  /** The one feeling the viewer should have. */
  feeling?: string
  /** Which path idea (or a new one) carries the hero and why it fits this product (docs/design/motion-playbook.md). */
  motionIdea?: string
  beats: PlanBeat[]
}

export interface Plan {
  /** Absent in plans made before 29 Nov; the AI always writes it first. */
  concept?: PlanConcept
  /** Seconds */
  duration: number
  background: PlanBackground
  paths: PlanPath[]
  objects: PlanObject[]
}

// ---------------------------------------------------------------------------------------------------------------------
// The strict check: structure, types and the word lists. Numbers only have to be finite; the repair brings them in range.

const oneOf = <T extends string | number>(list: readonly T[], v: unknown): v is T => (list as readonly unknown[]).includes(v)
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const exactKeys = (v: Record<string, unknown>, required: readonly string[], optional: readonly string[] = []): boolean => {
  const keys = Object.keys(v)
  return required.every((k) => keys.includes(k)) && keys.every((k) => required.includes(k) || optional.includes(k))
}
const hex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)

function parseBackground(v: unknown): PlanBackground | null {
  if (!isObject(v) || !exactKeys(v, ['type', 'colors', 'angle'])) return null
  if (!oneOf(['solid', 'gradient'] as const, v.type) || !finite(v.angle)) return null
  if (!Array.isArray(v.colors) || v.colors.length < 1 || v.colors.length > 2 || !v.colors.every(hex)) return null
  return { type: v.type, colors: [...(v.colors as string[])], angle: v.angle }
}

function parsePath(v: unknown): PlanPath | null {
  if (!isObject(v) || !exactKeys(v, ['id', 'shape', 'box', 'feel', 'speed', 'loop', 'backAndForth', 'turnWithPath', 'pauses'])) return null
  if (typeof v.id !== 'string' || v.id.length < 1 || v.id.length > 20 || !/^[\w-]+$/.test(v.id)) return null
  if (!oneOf(PLAN_SHAPES, v.shape) || !oneOf(PLAN_FEELS, v.feel) || !finite(v.speed)) return null
  if (typeof v.loop !== 'boolean' || typeof v.backAndForth !== 'boolean' || typeof v.turnWithPath !== 'boolean') return null
  const b = v.box
  if (!isObject(b) || !exactKeys(b, ['x', 'y', 'w', 'h']) || !finite(b.x) || !finite(b.y) || !finite(b.w) || !finite(b.h)) return null
  if (!Array.isArray(v.pauses) || v.pauses.length > 8) return null
  const pauses: PlanPause[] = []
  for (const p of v.pauses) {
    if (!isObject(p) || !exactKeys(p, ['at', 'seconds']) || !finite(p.at) || !finite(p.seconds)) return null
    pauses.push({ at: p.at, seconds: p.seconds })
  }
  return { id: v.id, shape: v.shape, box: { x: b.x, y: b.y, w: b.w, h: b.h }, feel: v.feel, speed: v.speed, loop: v.loop, backAndForth: v.backAndForth, turnWithPath: v.turnWithPath, pauses }
}

function parseStyle(v: unknown): PlanTextStyle | null {
  if (!isObject(v) || !exactKeys(v, ['size', 'weight', 'color', 'maxWidth'])) return null
  if (!finite(v.size) || !finite(v.weight) || !hex(v.color) || !finite(v.maxWidth)) return null
  // Gemini's schema has no numeric enum for the weight (an integer with a hint), so any number is read as the nearest of 400, 700 and 900
  const weight = TEXT_WEIGHTS.reduce((best, w) => (Math.abs(w - (v.weight as number)) < Math.abs(best - (v.weight as number)) ? w : best), 700 as (typeof TEXT_WEIGHTS)[number])
  return { size: v.size, weight, color: v.color, maxWidth: v.maxWidth }
}

const OBJECT_REQUIRED = ['kind', 'pathId', 'startAt', 'endAt', 'enter', 'enterDuration', 'exit', 'exitDuration', 'scaleFrom', 'scaleTo', 'opacityFrom', 'opacityTo'] as const
const OBJECT_OPTIONAL = ['text', 'style', 'shape', 'color', 'size'] as const

function parseObject(v: unknown): PlanObject | null {
  if (!isObject(v) || !exactKeys(v, OBJECT_REQUIRED, OBJECT_OPTIONAL)) return null
  if (!oneOf(OBJECT_KINDS, v.kind) || typeof v.pathId !== 'string') return null
  if (!oneOf(REVEALS, v.enter) || !oneOf(REVEALS, v.exit)) return null
  for (const k of ['startAt', 'endAt', 'enterDuration', 'exitDuration', 'scaleFrom', 'scaleTo', 'opacityFrom', 'opacityTo'] as const) if (!finite(v[k])) return null
  const out: PlanObject = {
    kind: v.kind,
    pathId: v.pathId,
    startAt: v.startAt as number,
    endAt: v.endAt as number,
    enter: v.enter,
    enterDuration: v.enterDuration as number,
    exit: v.exit,
    exitDuration: v.exitDuration as number,
    scaleFrom: v.scaleFrom as number,
    scaleTo: v.scaleTo as number,
    opacityFrom: v.opacityFrom as number,
    opacityTo: v.opacityTo as number,
  }
  if ('text' in v) {
    if (typeof v.text !== 'string') return null
    out.text = v.text
  }
  if ('style' in v) {
    const style = parseStyle(v.style)
    if (!style) return null
    out.style = style
  }
  if ('shape' in v) {
    if (!oneOf(OBJECT_SHAPES, v.shape)) return null
    out.shape = v.shape
  }
  if ('color' in v) {
    if (!hex(v.color)) return null
    out.color = v.color
  }
  if ('size' in v) {
    if (!finite(v.size)) return null
    out.size = v.size
  }
  return out
}

function parseConcept(v: unknown): PlanConcept | null {
  if (!isObject(v) || !exactKeys(v, ['idea', 'beats'], ['personality', 'feeling', 'motionIdea']) || typeof v.idea !== 'string') return null
  for (const k of ['personality', 'feeling', 'motionIdea'] as const) if (k in v && typeof v[k] !== 'string') return null
  if (!Array.isArray(v.beats) || v.beats.length < 3 || v.beats.length > 4) return null
  const beats: PlanBeat[] = []
  for (const b of v.beats) {
    if (!isObject(b) || !exactKeys(b, ['from', 'to', 'what', 'why']) || !finite(b.from) || !finite(b.to)) return null
    if (typeof b.what !== 'string' || typeof b.why !== 'string') return null
    beats.push({ from: b.from, to: b.to, what: b.what, why: b.why })
  }
  const extra = Object.fromEntries((['personality', 'feeling', 'motionIdea'] as const).filter((k) => typeof v[k] === 'string').map((k) => [k, v[k] as string]))
  return { idea: v.idea, ...extra, beats }
}

/**
 * The plan when `value` is structurally exactly one (the keys, the types, the word lists, #RRGGBB colours), else null.
 * Returns a fresh copy. Numbers may be out of range: `repairPlan` brings them in.
 */
export function parsePlan(value: unknown): Plan | null {
  if (!isObject(value) || !exactKeys(value, ['duration', 'background', 'paths', 'objects'], ['concept'])) return null
  if (!finite(value.duration)) return null
  let concept: PlanConcept | undefined
  if ('concept' in value) {
    const c = parseConcept(value.concept)
    if (!c) return null
    concept = c
  }
  const background = parseBackground(value.background)
  if (!background) return null
  if (!Array.isArray(value.paths) || value.paths.length < 1 || value.paths.length > 12) return null
  if (!Array.isArray(value.objects) || value.objects.length < 1 || value.objects.length > 24) return null
  const paths: PlanPath[] = []
  for (const p of value.paths) {
    const path = parsePath(p)
    if (!path) return null
    paths.push(path)
  }
  const objects: PlanObject[] = []
  for (const o of value.objects) {
    const object = parseObject(o)
    if (!object) return null
    objects.push(object)
  }
  return { ...(concept ? { concept } : {}), duration: value.duration, background, paths, objects }
}

// ---------------------------------------------------------------------------------------------------------------------
// The concept: the beats and the plan's timing have to agree.

/** How far an object may start outside every beat before the plan and its concept are said to disagree, in seconds. */
export const BEAT_SLACK = 0.5

/** The beat that starts at `at` seconds (within the slack), or null. */
const beatAt = (beats: readonly PlanBeat[], at: number): PlanBeat | null => beats.find((b) => at >= b.from - BEAT_SLACK && at <= b.to + BEAT_SLACK) ?? null

/**
 * Where the plan and its concept disagree, in plain words (empty: they agree). A plan with no concept is a problem for a
 * live answer (the AI must write one); a beat outside the scene, or an object that starts when no beat is running, is too.
 */
export function conceptProblems(plan: Plan): string[] {
  const c = plan.concept
  if (!c) return ['the plan has no concept']
  const problems: string[] = []
  for (const b of c.beats) if (!(b.from >= -BEAT_SLACK && b.to <= plan.duration + BEAT_SLACK && b.to > b.from)) problems.push(`a beat (${b.from}-${b.to} s) is outside the ${plan.duration} s scene`)
  for (const o of plan.objects) if (!beatAt(c.beats, o.startAt)) problems.push(`an object starts at ${o.startAt} s when no beat is running`)
  return problems
}

const cleanLine = (s: string, max: number): string => s.replace(/\s+/g, ' ').trim().slice(0, max)

/** What a live answer's concept is still missing: the product's personality, the one feeling, the motion idea (empty: complete). */
export function conceptGaps(plan: Plan): string[] {
  const c = plan.concept
  if (!c) return ['personality', 'feeling', 'motionIdea']
  return (['personality', 'feeling', 'motionIdea'] as const).filter((k) => !c[k]?.trim())
}

/** The main path of a plan: the shape the hero rides (the photo, else the biggest text, else the first object), and the length of each beat. */
export function motionOf(plan: Plan): { motionIdea?: string; mainPath: PlanShape; beats: number[] } {
  const hero = plan.objects.find((o) => o.kind === 'photo') ?? [...plan.objects].filter((o) => o.kind === 'text').sort((a, b) => (b.style?.size ?? 0) - (a.style?.size ?? 0))[0] ?? plan.objects[0]
  const moving = plan.paths.find((p) => p.id === hero?.pathId && p.shape !== 'point') ?? plan.paths.find((p) => p.shape !== 'point' && plan.objects.some((o) => o.pathId === p.id))
  return {
    ...(plan.concept?.motionIdea ? { motionIdea: plan.concept.motionIdea } : {}),
    mainPath: moving?.shape ?? 'point',
    beats: (plan.concept?.beats ?? []).map((b) => Math.round((b.to - b.from) * 10) / 10),
  }
}

/** The concept brought in line with the repaired plan: tidy words, beats inside the scene in order, and every object inside a beat. */
function fitConcept(c: PlanConcept, duration: number, objects: readonly PlanObject[], note: (s: string) => void): PlanConcept {
  const beats = c.beats
    .map((b) => {
      const from = round3(clamp(b.from, 0, duration - 0.2))
      const to = round3(clamp(b.to, from + 0.2, duration))
      return { from, to, what: cleanLine(b.what, 160), why: cleanLine(b.why, 160) }
    })
    .sort((a, b) => a.from - b.from)
  // an object that starts when no beat runs: the nearest beat stretches to cover it (the plan's timing wins, the words stay)
  for (const o of objects) {
    if (beatAt(beats, o.startAt)) continue
    const nearest = beats.reduce((best, b) => (Math.min(Math.abs(o.startAt - b.from), Math.abs(o.startAt - b.to)) < Math.min(Math.abs(o.startAt - best.from), Math.abs(o.startAt - best.to)) ? b : best))
    if (o.startAt < nearest.from) nearest.from = round3(Math.max(0, o.startAt))
    else nearest.to = round3(Math.min(duration, Math.max(nearest.to, o.startAt + 0.3)))
    note('a beat was stretched to cover when an object starts')
  }
  const extra = Object.fromEntries((['personality', 'feeling', 'motionIdea'] as const).filter((k) => typeof c[k] === 'string').map((k) => [k, cleanLine(c[k] as string, 200)]))
  const next = { idea: cleanLine(c.idea, 200), ...extra, beats }
  if (JSON.stringify(next) !== JSON.stringify(c)) note('the concept was tidied')
  return next
}

// ---------------------------------------------------------------------------------------------------------------------
// The repair: never show a broken scene, never fall back to a template.

export interface Frame {
  width: number
  height: number
  /** True when the seller attached a photo (the only way a photo object can be in the plan). */
  hasPhoto: boolean
}

export interface Repaired {
  plan: Plan
  /** What was changed, in plain words, for tests and the log. */
  fixes: string[]
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v)
const round3 = (v: number): number => Math.round(v * 1000) / 1000

/** The area an object may travel in, as 0-1 of the frame. */
export function safeArea(frame: Frame): { left: number; top: number; right: number; bottom: number } {
  const tall = frame.height / frame.width > 1.5
  const m = LIMITS.margin
  return { left: m, top: m, right: 1 - m, bottom: 1 - (tall ? LIMITS.marginBottomTall : m) }
}

/** Letters people read, with hashtags, emoji and control characters taken out; at most 30 characters, trimmed. */
export function cleanText(raw: string): string {
  const withoutMarks = raw
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0F\u200D]/gu, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/#\S*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  // at most 6 words (that is all that may be on screen at once) and 30 characters
  const words = withoutMarks.split(' ').filter(Boolean).slice(0, LIMITS.wordsOnScreen)
  return words.join(' ').slice(0, LIMITS.textChars).trim()
}

const wordCount = (t: string): number => t.split(/\s+/).filter(Boolean).length
/** How long a line of this many words should stay, in seconds. */
export const holdFor = (words: number): number => Math.max(LIMITS.holdMin, words / 3)

/** The text colour that reads on `background`: the plan's own when it has 4.5:1, else white or black, whichever is stronger. */
export function readableOn(color: string, background: readonly string[]): string {
  const bgL = background.map(luminance)
  const worst = (c: string) => Math.min(...bgL.map((l) => contrast(luminance(c), l)))
  if (worst(color) >= LIMITS.contrast) return parseHex(color) ?? color
  // pure white or black: on any one colour the stronger of the two always reaches 4.5 (4.58 at the worst grey)
  return worst('#FFFFFF') >= worst('#000000') ? '#FFFFFF' : '#000000'
}

/** True when some text colour reads on every colour of the background (always so for one colour; not for a light-to-dark gradient). */
export function canReadOn(background: readonly string[]): boolean {
  return ['#FFFFFF', '#000000'].some((c) => Math.min(...background.map((b) => contrast(luminance(c), luminance(b)))) >= LIMITS.contrast)
}

/** An estimate of how big a text is in the frame, as 0-1 of its width and height (the renderer measures the real thing). */
export function textExtent(text: string, style: PlanTextStyle, frame: Frame): { w: number; h: number } {
  const sizePx = (style.size / 100) * frame.height
  const full = text.length * sizePx * (style.weight === 900 ? 0.64 : style.weight === 700 ? 0.6 : 0.56)
  const limit = (style.maxWidth / 100) * frame.width
  const lines = Math.max(1, Math.ceil(full / limit))
  const wPx = Math.min(full, limit)
  return { w: wPx / frame.width, h: (lines === 1 ? sizePx * 1.2 : sizePx * 1.15 * lines) / frame.height }
}

/** Half the size of an object at scale 1, as 0-1 of the frame's width (x) and height (y). */
function halfOf(o: PlanObject, frame: Frame): { x: number; y: number } {
  if (o.kind === 'text' && o.text && o.style) {
    const e = textExtent(o.text, o.style, frame)
    return { x: e.w / 2, y: e.h / 2 }
  }
  const w = (o.size ?? 20) / 100
  return { x: w / 2, y: (w * frame.width) / frame.height / 2 }
}

/** True when at least one object rides a path that moves (any shape but a point). */
export function hasMovingPath(plan: Plan): boolean {
  return plan.objects.some((o) => plan.paths.some((p) => p.id === o.pathId && p.shape !== 'point'))
}

/** The default look of the plan's text when the model left a field out of range. */
const DEFAULT_STYLE: PlanTextStyle = { size: 9, weight: 900, color: '#FFFFFF', maxWidth: 76 }

/**
 * Brings any structurally valid plan into something safe to draw: everything inside the frame's safe area, text big
 * enough and readable (4.5:1), no two texts on top of each other at the same moment, no more than a few words on screen,
 * every time inside the scene. Pure; the same plan and frame always give the same result. Never returns a template.
 */
function repairOnce(input: Plan, frame: Frame): Repaired {
  const fixes: string[] = []
  const note = (s: string) => {
    if (!fixes.includes(s)) fixes.push(s)
  }
  const area = safeArea(frame)

  const duration = round3(clamp(input.duration, LIMITS.duration[0], LIMITS.duration[1]))
  if (duration !== input.duration) note('duration')

  // background: valid colours, a gradient needs two
  let colors = input.background.colors.map((c) => parseHex(c) ?? '#FFFFFF')
  let type = input.background.type
  if (type === 'gradient' && colors.length < 2) type = 'solid'
  // a gradient that no text colour can be read on at both ends (light to dark) becomes its first colour alone
  if (type === 'gradient' && !canReadOn(colors)) {
    type = 'solid'
    note('gradient made solid for contrast')
  }
  if (type === 'solid') colors = colors.slice(0, 1)
  const background: PlanBackground = { type, colors, angle: ((Math.round(input.background.angle) % 360) + 360) % 360 }

  // paths: at most 4, unique ids, boxes inside the safe area
  const seen = new Set<string>()
  let paths: PlanPath[] = input.paths.slice(0, LIMITS.paths[1]).map((p) => {
    let id = p.id
    for (let n = 2; seen.has(id); n++) id = `${p.id}-${n}`
    seen.add(id)
    const point = p.shape === 'point'
    const wMax = area.right - area.left
    const hMax = area.bottom - area.top
    // any size from nothing up to the safe area (a tiny box is just a small movement; the room-for-objects step below may
    // shrink a box further, so no minimum here, or a second repair would grow it back)
    // rounded first, so the limits for x and y are worked out from the size that is kept
    const w = point ? 0 : round3(clamp(p.box.w, 0, wMax))
    const h = point ? 0 : round3(clamp(p.box.h, 0, hMax))
    const x = clamp(p.box.x, area.left, area.right - w)
    const y = clamp(p.box.y, area.top, area.bottom - h)
    if (x !== p.box.x || y !== p.box.y || w !== p.box.w || h !== p.box.h) note('path box')
    const pauses = p.pauses
      .filter((q) => q.at > 0.02 && q.at < 0.98)
      .slice(0, LIMITS.pausesPerPath)
      .map((q) => ({ at: round3(q.at), seconds: round3(clamp(q.seconds, LIMITS.pauseSeconds[0], LIMITS.pauseSeconds[1])) }))
    return { ...p, id, box: { x: round3(x), y: round3(y), w: round3(w), h: round3(h) }, speed: Math.round(clamp(p.speed, 0, 100)), pauses }
  })
  const pathIds = new Set(paths.map((p) => p.id))
  const firstPath = paths[0]?.id ?? 'path-1'

  // objects: at most 8; a photo only when there is one; text cleaned; everything on a path that exists
  const rawObjects = input.objects.slice(0, LIMITS.objects[1] + 4)
  let objects: PlanObject[] = []
  for (const o of rawObjects) {
    if (o.kind === 'photo' && !frame.hasPhoto) {
      note('photo dropped (none attached)')
      continue
    }
    const pathId = pathIds.has(o.pathId) ? o.pathId : firstPath
    if (pathId !== o.pathId) note('object moved to an existing path')
    const out: PlanObject = {
      ...o,
      pathId,
      enterDuration: round3(clamp(o.enterDuration, LIMITS.revealSeconds[0], LIMITS.revealSeconds[1])),
      exitDuration: round3(clamp(o.exitDuration, LIMITS.revealSeconds[0], LIMITS.revealSeconds[1])),
      scaleFrom: round3(clamp(o.scaleFrom, LIMITS.scale[0], LIMITS.scale[1])),
      scaleTo: round3(clamp(o.scaleTo, LIMITS.scale[0], LIMITS.scale[1])),
      opacityFrom: round3(clamp(o.opacityFrom, 0, 1)),
      opacityTo: round3(clamp(o.opacityTo, 0, 1)),
    }
    if (o.kind === 'text') {
      const text = cleanText(o.text ?? '')
      if (!text) {
        note('empty text dropped')
        continue
      }
      if (text !== o.text) note('text cleaned')
      const s = o.style ?? DEFAULT_STYLE
      out.text = text
      out.style = {
        size: round3(clamp(s.size, LIMITS.textSize[0], LIMITS.textSize[1])),
        weight: s.weight,
        color: parseHex(s.color) ?? '#FFFFFF', // made readable at the end, once the times are settled
        maxWidth: round3(clamp(s.maxWidth, LIMITS.textWidth[0], LIMITS.textWidth[1])),
      }
      // a text that wraps into more lines than the frame can hold is made smaller until it fits (scale and box can't fix that)
      while (out.style.size > LIMITS.textSize[0] && textExtent(text, out.style, frame).h > 0.9) {
        out.style = { ...out.style, size: Math.max(LIMITS.textSize[0], Math.floor(out.style.size * 0.9 * 1000) / 1000) }
      }
      if (out.style.size !== s.size) note('text size')
    } else {
      delete out.text
      delete out.style
      // a width in percent of the frame's width; never so wide that a square one would be taller than the frame
      const widest = Math.min(90, (90 * frame.height) / frame.width)
      out.size = Math.floor(clamp(o.size ?? (o.kind === 'photo' ? 55 : 22), 6, widest) * 1000) / 1000
      if (o.kind === 'shape') {
        out.shape = o.shape ?? 'circle'
        out.color = o.color ?? '#6366F1'
      }
    }
    objects.push(out)
  }
  objects = objects.slice(0, LIMITS.objects[1])
  if (objects.length === 0) {
    // an empty plan is not a scene: the seller's own words could not be used. The caller shows a message and keeps the prompt.
    note('no objects left')
  }

  // Motion along a path is the point of Draw Motion: at least one object must ride a path that moves. If none does, the hero
  // (the photo, else the biggest text, else the first object) gets an arc across the frame. The shape is what is tested, not
  // the box size, so a later pass that shrinks the box for room cannot undo it and make this run again.
  const moves = (id: string) => paths.some((p) => p.id === id && p.shape !== 'point')
  if (objects.length > 0 && !objects.some((o) => moves(o.pathId))) {
    const hero = objects.find((o) => o.kind === 'photo') ?? [...objects].filter((o) => o.kind === 'text').sort((a, b) => (b.style?.size ?? 0) - (a.style?.size ?? 0))[0] ?? objects[0]
    if (hero) {
      note('hero path made to move (an arc across the frame)')
      const wide = area.right - area.left
      paths = paths.map((p) => (p.id === hero.pathId ? { ...p, shape: 'arc' as const, turnWithPath: false, box: { x: round3(area.left), y: round3(clamp(p.box.y - 0.06, area.top, area.bottom - 0.12)), w: round3(wide), h: 0.12 } } : p))
    }
  }

  // an object never grows past the frame: its scale is capped so half its size, times the scale, fits in half the frame
  objects = objects.map((o) => {
    const half = halfOf(o, frame)
    const cap = Math.floor(Math.max(LIMITS.scale[0], Math.min(LIMITS.scale[1], 0.5 / Math.max(half.x, 1e-6), 0.5 / Math.max(half.y, 1e-6))) * 1000) / 1000
    if (o.scaleFrom <= cap && o.scaleTo <= cap) return o
    note('scale (so it stays in the frame)')
    return { ...o, scaleFrom: Math.min(o.scaleFrom, cap), scaleTo: Math.min(o.scaleTo, cap) }
  })

  // objects stay inside the frame: a path's box leaves room for the biggest thing that rides on it
  paths = paths.map((p) => {
    let hx = 0
    let hy = 0
    for (const o of objects) {
      if (o.pathId !== p.id) continue
      const grow = Math.max(o.scaleFrom, o.scaleTo, 1)
      const half = halfOf(o, frame)
      hx = Math.max(hx, half.x * grow)
      hy = Math.max(hy, half.y * grow)
    }
    const lo = (v: number, size: number, min: number, max: number) => clamp(v, min, Math.max(min, max - size))
    const left = Math.min(hx, 0.5)
    const top = Math.min(hy, 0.5)
    const w = Math.min(p.box.w, Math.max(0, 1 - 2 * left))
    const h = Math.min(p.box.h, Math.max(0, 1 - 2 * top))
    const x = lo(p.box.x, w, left, 1 - left)
    const y = lo(p.box.y, h, top, 1 - top)
    if (x !== p.box.x || y !== p.box.y || w !== p.box.w || h !== p.box.h) note('path box (room for what rides on it)')
    return { ...p, box: { x: round3(x), y: round3(y), w: round3(w), h: round3(h) } }
  })

  // times inside the scene: it starts, it stays long enough, it ends no later than the scene
  objects = objects.map((o) => {
    const hold = o.kind === 'text' ? holdFor(wordCount(o.text ?? '')) : 0.6
    const startAt = round3(clamp(o.startAt, 0, Math.max(0, duration - hold)))
    const endAt = round3(clamp(Math.max(o.endAt, startAt + hold), startAt + hold, duration))
    if (startAt !== o.startAt || endAt !== o.endAt) note('times')
    return { ...o, startAt, endAt }
  })

  // texts never sit on top of each other: texts whose areas and times overlap are moved apart in time
  const pathById = new Map(paths.map((p) => [p.id, p]))
  const area2 = (o: PlanObject) => {
    const p = pathById.get(o.pathId)
    const ext = o.style && o.text ? textExtent(o.text, o.style, frame) : { w: 0, h: 0 }
    const b = p?.box ?? { x: 0.5, y: 0.5, w: 0, h: 0 }
    return { x0: b.x - ext.w / 2, x1: b.x + b.w + ext.w / 2, y0: b.y - ext.h / 2, y1: b.y + b.h + ext.h / 2 }
  }
  const overlapArea = (a: ReturnType<typeof area2>, b: ReturnType<typeof area2>) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
  const texts = objects.filter((o) => o.kind === 'text').sort((a, b) => a.startAt - b.startAt)
  const placed: PlanObject[] = []
  const dropped = new Set<PlanObject>()
  for (const t of texts) {
    let start = t.startAt
    const hold = holdFor(wordCount(t.text ?? ''))
    const length = Math.max(hold, t.endAt - t.startAt)
    for (let guard = 0; guard < 20; guard++) {
      const end = start + length
      const clash = placed.find((q) => start < q.endAt && q.startAt < end && (overlapArea(area2(q), area2(t)) || wordsAt(placed, start, end) + wordCount(t.text ?? '') > LIMITS.wordsOnScreen))
      if (!clash) break
      start = round3(clash.endAt)
    }
    if (start + hold > duration + 1e-6) {
      dropped.add(t)
      note('text dropped (no room in time)')
      continue
    }
    const moved = { ...t, startAt: round3(start), endAt: round3(Math.min(duration, start + length)) }
    if (moved.startAt !== t.startAt) note('text moved apart in time')
    placed.push(moved)
    objects = objects.map((o) => (o === t ? moved : o))
  }
  objects = objects.filter((o) => !dropped.has(o))

  // text colours last, when every time is final: a text that rides on a shape (a label on a pill) must read on that shape,
  // otherwise on the background behind it
  const finalObjects = objects
  objects = objects.map((o) => {
    if (o.kind !== 'text' || !o.style) return o
    const behind = finalObjects.filter((q) => q.kind === 'shape' && q.pathId === o.pathId && q.startAt < o.endAt && o.startAt < q.endAt)
    // the shape drawn last is the one directly behind the text (later objects draw on top)
    const top = behind[behind.length - 1]
    const backdrop = top ? [parseHex(top.color ?? '') ?? '#FFFFFF'] : background.colors
    const color = readableOn(o.style.color, backdrop)
    if (color !== o.style.color) note('text colour changed for contrast')
    return { ...o, style: { ...o.style, color } }
  })

  const concept = input.concept ? fitConcept(input.concept, duration, objects, note) : undefined
  return { plan: { ...(concept ? { concept } : {}), duration, background, paths, objects }, fixes }
}

/**
 * The repair, run until it stops changing the plan (a pass can move a box by a rounding step that the next pass would
 * move back; two or three passes settle it). So repairing a repaired plan always changes nothing.
 */
export function repairPlan(input: Plan, frame: Frame): Repaired {
  let current = input
  const fixes: string[] = []
  for (let pass = 0; pass < 5; pass++) {
    const r = repairOnce(current, frame)
    for (const f of r.fixes) if (!fixes.includes(f)) fixes.push(f)
    const same = JSON.stringify(r.plan) === JSON.stringify(current)
    current = r.plan
    if (same) break
  }
  return { plan: current, fixes }
}

/** Words on screen in the window [from, to) among `list`. */
function wordsAt(list: readonly PlanObject[], from: number, to: number): number {
  let most = 0
  for (const sample of [from, (from + to) / 2, to - 0.001]) {
    let n = 0
    for (const o of list) if (o.kind === 'text' && o.startAt <= sample && sample < o.endAt) n += wordCount(o.text ?? '')
    most = Math.max(most, n)
  }
  return most
}

/** Words on screen at the busiest moment of a plan (for tests and the contact sheet). */
export function busiestWords(plan: Plan): number {
  let most = 0
  for (let t = 0; t < plan.duration; t += 0.05) most = Math.max(most, wordsAt(plan.objects, t, t + 0.001))
  return most
}

/** What the progress chip says: the shape and the feel of the first path, then the first text (or putting it together). */
export function planSteps(plan: Plan): string[] {
  const path = plan.paths[0]
  const steps = [`${plan.duration} s long`]
  if (path) steps.push(`${path.shape.replace('-', ' ')} path`, `${path.feel} feel`)
  const first = plan.objects.find((o) => o.kind === 'text')?.text
  steps.push(first ? `Writing “${first}”…` : 'Putting it together…')
  return steps
}
