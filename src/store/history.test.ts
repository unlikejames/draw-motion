import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { MAX_HISTORY, emptyHistory, pushHistory, redoHistory, undoHistory } from './history'

describe('history', () => {
  it('starts empty and has nothing to undo or redo', () => {
    expect(undoHistory(emptyHistory<number>(), 1)).toBeNull()
    expect(redoHistory(emptyHistory<number>(), 1)).toBeNull()
  })

  it('undo returns the snapshot from before, and redo returns the one undone', () => {
    const h = pushHistory(pushHistory(emptyHistory<number>(), 1), 2)
    const back = undoHistory(h, 3)
    expect(back?.value).toBe(2)
    const forward = back ? redoHistory(back.history, back.value) : null
    expect(forward?.value).toBe(3)
  })

  it('a new edit forgets redo', () => {
    const h = pushHistory(emptyHistory<number>(), 1)
    const back = undoHistory(h, 2)
    expect(back).not.toBeNull()
    if (back) expect(pushHistory(back.history, 1).redo).toEqual([])
  })

  it('[PBT] never keeps more than MAX_HISTORY snapshots, and keeps the newest', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 200 }), (n) => {
        let h = emptyHistory<number>()
        for (let k = 0; k < n; k++) h = pushHistory(h, k)
        expect(h.undo.length).toBe(Math.min(n, MAX_HISTORY))
        if (n > 0) expect(h.undo[h.undo.length - 1]).toBe(n - 1)
      }),
    )
  })

  it('[PBT] undoing then redoing everything returns to the start', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: MAX_HISTORY }), (n) => {
        let h = emptyHistory<number>()
        for (let k = 0; k < n; k++) h = pushHistory(h, k)
        let current = n
        for (let k = 0; k < n; k++) {
          const step = undoHistory(h, current)
          if (!step) return false
          h = step.history
          current = step.value
        }
        if (current !== 0) return false
        for (let k = 0; k < n; k++) {
          const step = redoHistory(h, current)
          if (!step) return false
          h = step.history
          current = step.value
        }
        return current === n
      }),
    )
  })
})
