import { describe, expect, it } from 'vitest'
import { TITLE_WORDS, TYPE_MS, typedAt } from './TypedTitle'

describe('the typed start title (James, 2 Dec)', () => {
  it('types a word letter by letter, holds it, takes it back, then types the next; round and round', () => {
    expect(typedAt(0)).toEqual({ word: 0, letters: 1 })
    const typed = TITLE_WORDS[0].length * TYPE_MS.type
    expect(typedAt(typed + 10)).toEqual({ word: 0, letters: TITLE_WORDS[0].length })
    const erased = typed + TYPE_MS.hold + TITLE_WORDS[0].length * TYPE_MS.erase
    expect(typedAt(erased + 1)).toEqual({ word: 1, letters: 0 })
    expect(typedAt(erased + TYPE_MS.gap + 1).word).toBe(1)
    const cycle = TITLE_WORDS.reduce((n, w) => n + w.length * (TYPE_MS.type + TYPE_MS.erase) + TYPE_MS.hold + TYPE_MS.gap, 0)
    expect(typedAt(cycle)).toEqual({ word: 0, letters: 1 })
  })
})
