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

  it('5 a day, 2000 tokens, 25 s', () => {
    expect(VISITOR_DAILY).toBe(5)
    expect(PLAN_MAX_TOKENS).toBe(2000)
    expect(TIMEOUT_MS).toBe(25_000)
  })
})
