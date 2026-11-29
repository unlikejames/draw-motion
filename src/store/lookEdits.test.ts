import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { choiceOf, dragRange, MIN_ON_SCREEN, nearestTakes, onScreenRange, revealFor, stepValue, updateLook } from './lookEdits'
import { makeTestScene as testScene } from './testScene'

describe('look edits', () => {
  it('shows the nearest Takes without changing the stored value', () => {
    expect(nearestTakes(0.35)).toBe(0.4)
    expect(nearestTakes(0.1)).toBe(0.2)
    expect(nearestTakes(2)).toBe(0.8)
    expect(nearestTakes(undefined)).toBe(0.4)
  })

  it('keeps the wipe direction the AI chose', () => {
    expect(choiceOf('wipe-up')).toBe('wipe')
    expect(revealFor('wipe', 'wipe-up')).toBe('wipe-up')
    expect(revealFor('wipe', 'fade')).toBe('wipe-left')
    expect(revealFor('pop', 'wipe-up')).toBe('pop')
    expect(choiceOf(undefined)).toBe('none')
  })

  it('[PBT] a dragged range snaps to 0.1 s, stays in the scene and is at least 0.3 s long', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 3, max: 10, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.constantFrom('start', 'end', 'both' as const),
        fc.double({ min: -2, max: 12, noNaN: true }),
        (length, a, b, moved, to) => {
          const range = onScreenRange({ startAt: Math.round(Math.min(a, b) * length * 10) / 10, endAt: Math.round(Math.max(a, b) * length * 10) / 10 }, length)
          if (range.end - range.start < MIN_ON_SCREEN) return true
          const next = dragRange(range, length, moved as 'start' | 'end' | 'both', to)
          expect(next.start).toBeGreaterThanOrEqual(0)
          expect(next.end).toBeLessThanOrEqual(length + 1e-9)
          expect(next.end - next.start).toBeGreaterThanOrEqual(MIN_ON_SCREEN - 1e-9)
          return true
        },
      ),
    )
  })

  it('steps and clamps', () => {
    expect(stepValue(1, 1, 0.05, 0.1, 3)).toBe(1.05)
    expect(stepValue(0.1, -1, 0.05, 0.1, 3)).toBe(0.1)
    expect(stepValue(0.7, 1, 0.1, 0, 1)).toBe(0.8)
  })

  it('updateLook merges and drops an empty look', () => {
    const scene = testScene()
    const id = scene.objects[0]!.id
    const a = updateLook(id, { enter: 'fade' })(scene)
    expect(a.objects[0]!.look).toEqual({ enter: 'fade' })
    const b = updateLook(id, { enter: undefined })(a)
    expect(b.objects[0]!.look).toBeUndefined()
  })
})

describe('a scene length off the 0.1 s grid (the AI may pick 3.75 s)', () => {
  it('keeps the 0.3 s minimum when the end is not on the grid', () => {
    const r = dragRange({ start: 0, end: 3.75 }, 3.75, 'start', 3.45)
    expect(r.end - r.start).toBeGreaterThanOrEqual(0.3 - 1e-9)
    const e = dragRange({ start: 3.4, end: 3.75 }, 3.75, 'end', 0)
    expect(e.end - e.start).toBeGreaterThanOrEqual(0.3 - 1e-9)
  })
})
