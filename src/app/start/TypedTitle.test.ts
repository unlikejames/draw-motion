import { describe, expect, it } from 'vitest'
import { TITLE_WORDS, TYPING, keyMs, typingScript } from './TypedTitle'

describe('the typed start title (James, 3 Dec)', () => {
  const script = typingScript()

  it('blinks twice, takes the word back letter by letter, types the next letter by letter, blinks twice again', () => {
    expect(script[0]).toEqual({ kind: 'blink', word: 0, ms: TYPING.blink * 4 })
    const firstErase = script.slice(1, 1 + TITLE_WORDS[0].length)
    expect(firstErase.map((s) => (s.kind === 'erase' ? s.letters : -1))).toEqual([5, 4, 3, 2, 1, 0])
    const gap = script[1 + TITLE_WORDS[0].length]
    expect(gap).toMatchObject({ kind: 'gap', word: 1 })
    const typed = script.filter((s) => s.kind === 'type' && s.word === 1).slice(0, TITLE_WORDS[1].length)
    expect(typed.map((s) => (s.kind === 'type' ? s.letters : 0))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
  })

  it('keys come unevenly, between 55 and 95 ms, the same each visit', () => {
    const times = TITLE_WORDS[1].split('').map((_, i) => keyMs(1, i + 1))
    expect(new Set(times).size).toBeGreaterThan(3)
    for (const t of times) expect(t).toBeGreaterThanOrEqual(TYPING.keyMin)
    for (const t of times) expect(t).toBeLessThanOrEqual(TYPING.keyMax)
    expect(keyMs(2, 3)).toBe(keyMs(2, 3))
  })

  it('two rounds, then it types the first word again and stops', () => {
    expect(script.filter((s) => s.kind === 'gap')).toHaveLength(TITLE_WORDS.length * TYPING.rounds)
    expect(script.at(-1)).toEqual({ kind: 'done', word: 0 })
    expect(script.at(-2)).toMatchObject({ kind: 'blink', word: 0 })
  })
})
