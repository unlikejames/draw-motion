/**
 * Dev only: how much the repair changed of the AI's design, so we can see whether repair is undoing it (29 Nov). Counts every
 * value that differs between the plan the AI wrote and the plan that was drawn. Nothing is logged in a production build.
 */

/** How many values differ between two plain JSON values (an added or removed key or item counts as one per value). */
export function changedFields(before: unknown, after: unknown): number {
  if (before === after) return 0
  const bothObjects = typeof before === 'object' && before !== null && typeof after === 'object' && after !== null
  if (!bothObjects) return 1
  const a = before as Record<string, unknown>
  const b = after as Record<string, unknown>
  let n = 0
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) n += changedFields(a[key], b[key])
  return n
}

/** Logs "[repair] start screen: 7 values changed (what it did)" in development. */
export function logRepair(where: string, before: unknown, after: unknown, fixes: readonly string[]): void {
  if (!import.meta.env.DEV) return
  const n = changedFields(before, after)
  console.debug(`[repair] ${where}: ${n} value${n === 1 ? '' : 's'} changed${fixes.length ? ` (${fixes.join('; ')})` : ''}`)
}
