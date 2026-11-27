import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { makePath } from '../engine/testHelpers'
import type { Scene } from '../render/scene'
import { forgetPath } from './forgetPath'
import { createEditorStore } from './editorStore'

const blank: Scene = { width: 1080, height: 1920, background: '#FFFFFF', paths: [], objects: [] }
const path = (id: string) => makePath({ id, points: [{ x: 0, y: 0 }, { x: 100, y: 100 }] })

describe('forgetPath: a path out of the scene and its history, no step left behind (James, 27 Nov)', () => {
  it('added then forgotten: as if it was never there', () => {
    const store = createEditorStore(blank)
    store.getState().addFinishedPath(path('starter'))
    expect(store.getState().undoStack).toHaveLength(1)
    store.getState().forgetPath('starter')
    expect(store.getState().document.paths).toHaveLength(0)
    expect(store.getState().undoStack).toHaveLength(0)
    expect(store.getState().redoStack).toHaveLength(0)
  })

  it('the user\'s own steps keep their place, before and after the forgotten path', () => {
    const store = createEditorStore(blank)
    store.getState().addFinishedPath(path('a'))
    store.getState().addFinishedPath(path('starter'))
    store.getState().addFinishedPath(path('b'))
    store.getState().forgetPath('starter')
    expect(store.getState().document.paths.map((p) => p.id).sort()).toEqual(['a', 'b'])
    expect(store.getState().undoStack).toHaveLength(2)
    store.getState().undo()
    expect(store.getState().document.paths.map((p) => p.id)).toEqual(['a'])
    store.getState().undo()
    expect(store.getState().document.paths).toHaveLength(0)
  })

  it('[PBT] for any mix of the user\'s paths and one forgotten path, no snapshot holds it and no two steps in a row match', () => {
    fc.assert(
      fc.property(fc.array(fc.boolean(), { minLength: 1, maxLength: 8 }), fc.integer({ min: 0, max: 7 }), (adds, at) => {
        const store = createEditorStore(blank)
        let n = 0
        adds.forEach((_, i) => {
          if (i === Math.min(at, adds.length - 1)) store.getState().addFinishedPath(path('starter'))
          store.getState().addFinishedPath(path(`u${n++}`))
        })
        store.getState().forgetPath('starter')
        const { document, undoStack } = store.getState()
        expect(document.paths.some((p) => p.id === 'starter')).toBe(false)
        for (const s of undoStack) expect(s.paths.some((p) => p.id === 'starter')).toBe(false)
        const chain = [...undoStack, document].map((s) => JSON.stringify(s))
        for (let i = 1; i < chain.length; i++) expect(chain[i]).not.toBe(chain[i - 1])
        expect(document.paths).toHaveLength(n) // every user path is still there
        expect(undoStack).toHaveLength(n)
      }),
    )
  })

  it('pure: works on redo too, and leaves its input alone', () => {
    const a: Scene = { ...blank, paths: [path('starter')] }
    const input = { document: blank, undo: [] as Scene[], redo: [a] }
    const before = JSON.stringify(input)
    const out = forgetPath(input, 'starter')
    expect(out.redo).toHaveLength(0)
    expect(JSON.stringify(input)).toBe(before)
  })
})
