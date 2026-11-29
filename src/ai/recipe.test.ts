import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { FEELS, PATHS, PROMPT_MAX, SIZES, TEMPLATE_IDS, cleanPrompt, parseRecipe, recipeSteps } from './recipe'
import type { Recipe } from './recipe'

const valid: Recipe = { size: 'reel', template: 'product-reveal', path: 'arc', feel: 'bounce', pauses: [0.5], texts: ['20% off'] }

/** Any valid recipe. */
const recipeArb = fc.record({
  size: fc.constantFrom(...SIZES),
  template: fc.constantFrom(...TEMPLATE_IDS),
  path: fc.constantFrom(...PATHS),
  feel: fc.constantFrom(...FEELS),
  pauses: fc.array(fc.double({ min: 0.001, max: 0.999, noNaN: true }), { maxLength: 2 }),
  texts: fc.array(
    fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s === s.trim() && s.length > 0 && !/[\n\r\t]/.test(s)),
    { maxLength: 3 },
  ),
})

describe('parseRecipe (Spec 5, R3.2): strict', () => {
  it('a valid recipe passes and comes back as a copy', () => {
    const r = parseRecipe(valid)
    expect(r).toEqual(valid)
    expect(r).not.toBe(valid)
    expect(r?.pauses).not.toBe(valid.pauses)
  })

  it('wrong values, extra keys, missing keys, too many items, too long a line: all fail', () => {
    const bad: unknown[] = [
      null,
      'x',
      [],
      {},
      { ...valid, size: 'square' },
      { ...valid, template: 'party' },
      { ...valid, path: 'zigzag' },
      { ...valid, feel: 'wobble' },
      { ...valid, extra: 1 },
      Object.fromEntries(Object.entries(valid).filter(([k]) => k !== 'feel')),
      { ...valid, pauses: [0.2, 0.4, 0.6] },
      { ...valid, pauses: [0] },
      { ...valid, pauses: [1] },
      { ...valid, pauses: ['0.5'] },
      { ...valid, pauses: [Number.NaN] },
      { ...valid, texts: ['a', 'b', 'c', 'd'] },
      { ...valid, texts: ['x'.repeat(31)] },
      { ...valid, texts: [''] },
      { ...valid, texts: [' padded '] },
      { ...valid, texts: ['two\nlines'] },
      { ...valid, texts: [5] },
      { ...valid, pauses: 'none' },
    ]
    for (const b of bad) expect(parseRecipe(b), JSON.stringify(b)).toBeNull()
  })

  it('[PBT] every valid recipe passes unchanged', () => {
    fc.assert(
      fc.property(recipeArb, (r) => {
        expect(parseRecipe(r)).toEqual(r)
      }),
    )
  })

  it('[PBT] random JSON never passes unless it is a valid recipe', () => {
    fc.assert(
      fc.property(fc.jsonValue(), (v) => {
        const r = parseRecipe(v)
        if (r !== null) expect(parseRecipe(r)).toEqual(r)
        // anything that passes keeps to the limits
        if (r) {
          expect(r.pauses.length).toBeLessThanOrEqual(2)
          expect(r.texts.every((t) => t.length <= 30)).toBe(true)
        }
      }),
    )
  })

  it('[PBT] breaking one field of a valid recipe always fails', () => {
    const breakers: ((r: Recipe) => unknown)[] = [
      (r) => ({ ...r, size: `${r.size}!` }),
      (r) => ({ ...r, template: 42 }),
      (r) => ({ ...r, path: null }),
      (r) => ({ ...r, feel: r.feel.toUpperCase() }),
      (r) => ({ ...r, pauses: [...r.pauses, 0.5, 0.5, 0.5] }),
      (r) => ({ ...r, pauses: [1.5] }),
      (r) => ({ ...r, texts: [...r.texts, 'a', 'b', 'c', 'd'] }),
      (r) => ({ ...r, texts: ['y'.repeat(40)] }),
      (r) => ({ ...r, secret: 'k' }),
    ]
    fc.assert(
      fc.property(recipeArb, fc.integer({ min: 0, max: breakers.length - 1 }), (r, i) => {
        expect(parseRecipe((breakers[i] as (r: Recipe) => unknown)(r))).toBeNull()
      }),
    )
  })
})

describe('prompt and steps', () => {
  it('a prompt is 1 to 600 characters after trimming', () => {
    expect(PROMPT_MAX).toBe(600)
    expect(cleanPrompt('  New  sneakers ')).toBe('New sneakers')
    expect(cleanPrompt('')).toBeNull()
    expect(cleanPrompt('x'.repeat(PROMPT_MAX))).toHaveLength(PROMPT_MAX)
    expect(cleanPrompt('x'.repeat(PROMPT_MAX + 1))).toBeNull()
    expect(cleanPrompt(7)).toBeNull()
  })

  it('steps read like Figma 362:7971', () => {
    expect(recipeSteps(valid)).toEqual(['Reel 9:16', 'Arc path', 'Bounce feel', 'Writing “20% off”…'])
    expect(recipeSteps({ ...valid, texts: [] }).at(-1)).toBe('Putting it together…')
  })
})
