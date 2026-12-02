import { describe, expect, it } from 'vitest'
import { learnedPutOnPath, needsPathHint } from './pathHint'

function memory() {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
}

describe('the "Right-click it to put it on a path" hint (James, 2 Dec)', () => {
  it('shows until the user has put something on a path once, then never again in this browser', () => {
    const m = memory()
    expect(needsPathHint(m)).toBe(true)
    expect(needsPathHint(m)).toBe(true)
    learnedPutOnPath(m)
    expect(needsPathHint(m)).toBe(false)
  })
})
