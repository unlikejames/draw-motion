import { describe, expect, it } from 'vitest'
import { ROLL, TITLE_WORDS, wordAt } from './RollingTitle'

describe('the rolling start title (James, 3 Dec)', () => {
  it('rolls through the words in order, then settles on the first for good', () => {
    expect(TITLE_WORDS[0]).toBe('making')
    expect([0, 1, 2, 3, 4].map(wordAt)).toEqual([0, 1, 2, 3, 0])
    const last = TITLE_WORDS.length * ROLL.rounds
    expect(wordAt(last)).toBe(0)
    expect(wordAt(last + 7)).toBe(0)
  })
})
