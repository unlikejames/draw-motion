/**
 * Limits shared by the browser and the server for "Describe it" (the motion plan). The prompt rules and the daily count
 * are the Spec 5 ones (R5); the answer is a whole motion plan, so it gets more room and more time.
 */

// 600 since 28 Nov (James): Figma 02b has a long prompt of about 5 lines and no counter, so the box has none
export const PROMPT_MAX = 600
/** Set-ups per visitor a day (R5.3). */
export const VISITOR_DAILY = 5

/** The plan's JSON is capped at about this many tokens (docs/design/ai-motion-brain.md: about 1,500; a little spare). */
export const PLAN_MAX_TOKENS = 2000
/** The browser gives up after this long; a designed plan is a long answer. */
export const TIMEOUT_MS = 30_000

/** A prompt the box may send: spaces folded, trimmed, 1 to PROMPT_MAX (600) characters. Null otherwise. */
export function cleanPrompt(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const t = raw.replace(/\s+/g, ' ').trim()
  return t.length >= 1 && t.length <= PROMPT_MAX ? t : null
}
