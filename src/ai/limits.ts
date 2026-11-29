/**
 * Limits shared by the browser and the server for "Describe it" (the motion plan). The prompt rules and the daily count
 * are the old ones; the answer is a whole motion plan now, so it gets more room and more time than the old recipe did.
 */
export { PROMPT_MAX, VISITOR_DAILY, cleanPrompt } from './recipe'

/** The plan's JSON is capped at about this many tokens (docs/design/ai-motion-brain.md: about 1,500; a little spare). */
export const PLAN_MAX_TOKENS = 2000
/** The browser gives up after this long; a designed plan is a longer answer than a recipe was. */
export const TIMEOUT_MS = 25_000
