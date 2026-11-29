import { describe, expect, it, vi } from 'vitest'
import { changedFields, logRepair } from './devLog'
import { samplePlan } from './testPlan'

describe('the dev log of repair changes', () => {
  it('counts the values that differ, and nothing when the plan is the same', () => {
    expect(changedFields(samplePlan, JSON.parse(JSON.stringify(samplePlan)))).toBe(0)
    const moved = JSON.parse(JSON.stringify(samplePlan))
    moved.duration = 7
    moved.objects[0].style.color = '#000000'
    moved.paths.pop()
    expect(changedFields(samplePlan, moved)).toBeGreaterThanOrEqual(3)
    expect(changedFields({ a: [1, 2] }, { a: [1, 2, 3] })).toBe(1)
  })
  it('logs in development with the count and the fixes', () => {
    const spy = vi.spyOn(console, 'debug').mockImplementation(() => undefined)
    logRepair('test', { a: 1 }, { a: 2 }, ['duration'])
    expect(spy).toHaveBeenCalledWith('[repair] test: 1 value changed (duration)')
    spy.mockRestore()
  })
})
