/**
 * Feature flags. One flag today: AI_ENABLED, read from VITE_AI_ENABLED, default OFF (James, 2 Dec: the AI setup is hidden for
 * the Kiroween submission because its designs were not good enough to post; the code stays). Set `VITE_AI_ENABLED=true` in
 * `.env.local` or in Vercel to switch it back on; nothing else changes.
 *
 * It is a function, not a constant, so tests can force it either way (`setAiOverride`).
 */
let override: boolean | null = null

/** Tests only: force the flag on or off; null goes back to the environment. */
export function setAiOverride(value: boolean | null): void {
  override = value
}

/** True only when VITE_AI_ENABLED is the text "true". Everything AI (entry points, loader, glow, calls to /api/setup) is behind this. */
export function aiEnabled(): boolean {
  if (override !== null) return override
  return import.meta.env.VITE_AI_ENABLED === 'true'
}
