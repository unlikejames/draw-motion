/**
 * The "Describe it" recipe (Spec 5, R3): what the AI may choose for a new scene, and the one strict check used by the
 * browser and by the server function (`api/setup.ts`). Plain data and pure functions only.
 */

export const SIZES = ['reel', 'post', 'wide'] as const
export const TEMPLATE_IDS = ['blank', 'product-reveal', 'price-tag-drop', 'phone-slide-in', 'logo-pop'] as const
export const PATHS = ['line', 'arc', 'circle', 'spiral'] as const
export const FEELS = ['glide', 'bounce', 'zip', 'steady'] as const

export type RecipeSize = (typeof SIZES)[number]
export type RecipeTemplate = (typeof TEMPLATE_IDS)[number]
export type RecipePath = (typeof PATHS)[number]
export type RecipeFeel = (typeof FEELS)[number]

export interface Recipe {
  size: RecipeSize
  template: RecipeTemplate
  path: RecipePath
  feel: RecipeFeel
  /** 0 to 2 stops, each a fraction of the path, more than 0 and less than 1. */
  pauses: number[]
  /** 0 to 3 short lines of text, 1 to 30 characters each. */
  texts: string[]
}

/** Limits shared by the browser and the server (R5). */
// 600 since 28 Nov (James): Figma 02b has a long prompt of about 5 lines and no counter, so the box has none
export const PROMPT_MAX = 600
/** The AI's answer is capped at about this many tokens (R5.2). */
export const ANSWER_MAX_TOKENS = 400
/** Set-ups per visitor a day (R5.3). */
export const VISITOR_DAILY = 5
/** The browser gives up after this long (R5.4). */
export const TIMEOUT_MS = 10_000
export const MAX_PAUSES = 2
export const MAX_TEXTS = 3
export const TEXT_MAX = 30

const KEYS = ['size', 'template', 'path', 'feel', 'pauses', 'texts'] as const

const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v)

/**
 * The recipe when `value` is exactly a valid one, else null (R3.2): an object with these six keys and no others; the four
 * choices from their lists; 0-2 pauses strictly between 0 and 1; 0-3 texts of 1-30 characters (after trimming, no line
 * breaks). Returns a fresh copy, never the input.
 */
export function parseRecipe(value: unknown): Recipe | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const v = value as Record<string, unknown>
  const keys = Object.keys(v)
  if (keys.length !== KEYS.length || !KEYS.every((k) => keys.includes(k))) return null
  if (!oneOf(SIZES, v.size) || !oneOf(TEMPLATE_IDS, v.template) || !oneOf(PATHS, v.path) || !oneOf(FEELS, v.feel)) return null
  const { pauses, texts } = v
  if (!Array.isArray(pauses) || pauses.length > MAX_PAUSES) return null
  if (!pauses.every((p) => typeof p === 'number' && Number.isFinite(p) && p > 0 && p < 1)) return null
  if (!Array.isArray(texts) || texts.length > MAX_TEXTS) return null
  if (!texts.every((t) => typeof t === 'string' && t === t.trim() && t.length >= 1 && t.length <= TEXT_MAX && !/[\n\r\t]/.test(t))) return null
  return { size: v.size, template: v.template, path: v.path, feel: v.feel, pauses: [...(pauses as number[])], texts: [...(texts as string[])] }
}

/** A prompt the box may send: trimmed, 1 to PROMPT_MAX (600) characters. Null otherwise. */
export function cleanPrompt(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const t = raw.replace(/\s+/g, ' ').trim()
  return t.length >= 1 && t.length <= PROMPT_MAX ? t : null
}

/** The chip words for each choice (Figma 362:7971: "Reel 9:16", "Arc path", "Bounce feel"). */
export const SIZE_WORDS: Record<RecipeSize, string> = { reel: 'Reel 9:16', post: 'Post 4:5', wide: 'Wide 16:9' }
export const PATH_WORDS: Record<RecipePath, string> = { line: 'Line path', arc: 'Arc path', circle: 'Circle path', spiral: 'Spiral path' }
export const FEEL_WORDS: Record<RecipeFeel, string> = { glide: 'Glide feel', bounce: 'Bounce feel', zip: 'Zip feel', steady: 'Steady feel' }

/** The steps shown while it sets up, in order (R2.1); the last one says what text it is writing. */
export function recipeSteps(recipe: Recipe): string[] {
  const steps = [SIZE_WORDS[recipe.size], PATH_WORDS[recipe.path], FEEL_WORDS[recipe.feel]]
  const first = recipe.texts[0]
  steps.push(first ? `Writing “${first}”…` : 'Putting it together…')
  return steps
}
