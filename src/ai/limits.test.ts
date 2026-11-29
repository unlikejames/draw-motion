import { describe, expect, it } from 'vitest'
import { PLAN_MAX_TOKENS, PROMPT_MAX, TIMEOUT_MS, VISITOR_DAILY, cleanPrompt } from './limits'

describe('the Describe it limits (R5)', () => {
  it('a prompt is 1 to 600 characters after trimming', () => {
    expect(PROMPT_MAX).toBe(600)
    expect(cleanPrompt('  New  sneakers ')).toBe('New sneakers')
    expect(cleanPrompt('')).toBeNull()
    expect(cleanPrompt('x'.repeat(PROMPT_MAX))).toHaveLength(PROMPT_MAX)
    expect(cleanPrompt('x'.repeat(PROMPT_MAX + 1))).toBeNull()
    expect(cleanPrompt(7)).toBeNull()
  })

  it('5 a day, 2000 tokens, 30 s', () => {
    expect(VISITOR_DAILY).toBe(5)
    expect(PLAN_MAX_TOKENS).toBe(2000)
    expect(TIMEOUT_MS).toBe(30_000)
  })
})

describe('the waiting limits nest: server < browser < Vercel', () => {
  it('27 s, 30 s, 35 s, and the "longer" line comes at 15 s', async () => {
    const { PROVIDER_TIMEOUT_MS } = await import('../../server/setup')
    const { SLOW_AFTER_MS } = await import('./useSlow')
    const vercel = (await import('../../vercel.json')).default as { functions: Record<string, { maxDuration: number }> }
    expect(PROVIDER_TIMEOUT_MS).toBe(27_000)
    expect(PROVIDER_TIMEOUT_MS).toBeLessThan(TIMEOUT_MS)
    expect(vercel.functions['api/setup.js']?.maxDuration).toBe(35)
    expect(vercel.functions['api/setup.js']!.maxDuration * 1000).toBeGreaterThan(TIMEOUT_MS)
    expect(SLOW_AFTER_MS).toBe(15_000)
  })
})
