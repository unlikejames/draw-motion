import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { buildTemplate } from '../templates/templates'
import { SCENE_GAP, activeViewFromRow, offsetFrom, rowSize, sceneAt, sceneRect, sceneRow, viewAfterSwitch } from './sceneRow'
import { createEditorStore } from './editorStore'

const items = [
  { id: 'a', width: 1920, height: 1080 },
  { id: 'b', width: 1080, height: 1920 },
  { id: 'c', width: 1080, height: 1350 },
]

describe('scenes side by side (Figma 324:6125)', () => {
  it('sit left to right in project order, tops lined up, with the gap between', () => {
    const row = sceneRow(items)
    expect(row.map((r) => r.x)).toEqual([0, 1920 + SCENE_GAP, 1920 + SCENE_GAP + 1080 + SCENE_GAP])
    expect(rowSize(row)).toEqual({ width: 1920 + 1080 + 1080 + 2 * SCENE_GAP, height: 1920 })
    expect(offsetFrom(row, 'b', 'a')).toBe(-(1920 + SCENE_GAP))
  })

  it('finds the scene under a point; the gap and the space around are no scene', () => {
    const row = sceneRow(items)
    const view = { scale: 0.1, x: 100, y: 50 } // the active scene "a" at 100, 50
    expect(sceneAt(row, 'a', view, { x: 150, y: 60 })).toBe('a')
    expect(sceneAt(row, 'a', view, { x: 100 + 192 + 10, y: 60 })).toBeNull() // in the gap
    expect(sceneAt(row, 'a', view, { x: 100 + 212 + 5, y: 60 })).toBe('b')
    expect(sceneAt(row, 'a', view, { x: 150, y: 40 })).toBeNull() // above
    expect(sceneRect(row, 'a', view, 'c')).toEqual({ left: 100 + (1920 + 200 + 1080 + 200) * 0.1, top: 50, width: 108, height: 135 })
  })

  it('[PBT] switching the active scene never moves any scene on screen', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ width: fc.integer({ min: 16, max: 4096 }), height: fc.integer({ min: 16, max: 4096 }) }), { minLength: 2, maxLength: 5 }),
        fc.double({ min: 0.05, max: 4, noNaN: true }),
        fc.integer({ min: -2000, max: 2000 }),
        fc.nat(),
        fc.nat(),
        (sizes, scale, x, i, j) => {
          const row = sceneRow(sizes.map((s, k) => ({ id: `s${k}`, ...s })))
          const from = `s${i % sizes.length}`
          const to = `s${j % sizes.length}`
          const view = { scale, x, y: 30 }
          const next = viewAfterSwitch(row, from, to, view)
          for (const r of row) {
            const before = sceneRect(row, from, view, r.id)
            const after = sceneRect(row, to, next, r.id)
            expect(after?.left).toBeCloseTo(before?.left as number, 6)
            expect(after?.top).toBe(before?.top)
          }
        },
      ),
    )
  })

  it('a view of the whole row becomes the active scene\'s view', () => {
    const row = sceneRow(items)
    expect(activeViewFromRow(row, 'b', { scale: 0.1, x: 10, y: 20 })).toEqual({ scale: 0.1, x: 10 + 212, y: 20 })
  })

  it('the store: a new scene goes to the right of the last; switching keeps a zoomed view in place; Fit stays Fit', () => {
    const store = createEditorStore(buildTemplate('blank', 'wide'))
    const second = store.getState().addScene(buildTemplate('blank', 'reel'), 'Two')
    store.getState().switchScene('scene-1')
    const third = store.getState().addScene(buildTemplate('blank', 'post'), 'Three')
    expect(store.getState().scenes.map((s) => s.id)).toEqual(['scene-1', second, third])
    expect(store.getState().view).toBeNull()
    store.getState().switchScene('scene-1')
    store.getState().setView({ scale: 0.2, x: 100, y: 80 })
    store.getState().switchScene(second)
    expect(store.getState().view).toEqual({ scale: 0.2, x: 100 + (1920 + SCENE_GAP) * 0.2, y: 80 })
  })
})
