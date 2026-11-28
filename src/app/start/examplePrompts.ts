/**
 * The examples the empty prompt box types in, one after another (Figma "Spec — rotating example prompts" 394:12228): each
 * one types in, holds about 3 s, fades out, and the next one types in. Plain data and a pure clock, so it is easy to test.
 */
export const EXAMPLE_PROMPTS = [
  'Make a bouncy reel for my new sneakers, 20% off this week',
  'My burgers are $12 each, make the price drop in',
  "We're opening our new shop this Saturday, make it exciting",
  'Show off my handmade leather bags, slow and classy',
] as const

/** Time per typed letter, the hold once it is all there, and the fade out, in ms. */
export const TYPE_MS = 38
export const HOLD_MS = 3000
export const FADE_MS = 400

export interface ExampleFrame {
  /** Which example shows. */
  index: number
  /** The part typed in so far. */
  text: string
  /** 1 while typing and holding, falling to 0 while it fades. */
  opacity: number
}

const spanOf = (text: string) => text.length * TYPE_MS + HOLD_MS + FADE_MS

/** What the placeholder shows `ms` after it started. */
export function exampleAt(ms: number, examples: readonly string[] = EXAMPLE_PROMPTS): ExampleFrame {
  const cycle = examples.reduce((s, e) => s + spanOf(e), 0)
  let t = ((ms % cycle) + cycle) % cycle
  for (let index = 0; index < examples.length; index++) {
    const full = examples[index] ?? ''
    const span = spanOf(full)
    if (t < span) {
      const typed = Math.min(full.length, Math.floor(t / TYPE_MS) + 1)
      const fadeFrom = full.length * TYPE_MS + HOLD_MS
      const opacity = t < fadeFrom ? 1 : Math.max(0, 1 - (t - fadeFrom) / FADE_MS)
      return { index, text: full.slice(0, typed), opacity }
    }
    t -= span
  }
  return { index: 0, text: examples[0] ?? '', opacity: 1 }
}
