import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { makePath } from '../engine/testHelpers'
import type { Scene } from '../render/scene'
import { setSpeed } from './documentEdits'
import { createEditorStore, nextSceneName } from './editorStore'
import type { EditorStoreApi } from './editorStore'
import { makeTestScene, withBackground } from './testScene'

const blank = (w = 1080, h = 1920): Scene => ({ width: w, height: h, background: '#FFFFFF', paths: [makePath({ id: 'path-1' })], objects: [] })

describe('scenes like slides (Spec 4)', () => {
  it('starts with one scene, "Scene 1", on the canvas', () => {
    const store = createEditorStore(makeTestScene())
    expect(store.getState().scenes.map((s) => s.name)).toEqual(['Scene 1'])
    expect(store.getState().currentSceneId).toBe('scene-1')
  })

  it('adding a scene puts it after the current one and on the canvas, with its own empty history and nothing selected', () => {
    const store = createEditorStore(makeTestScene())
    store.getState().edit(withBackground('#111111'))
    const id = store.getState().addScene(blank(1920, 1080))
    const s = store.getState()
    expect(s.scenes.map((x) => x.name)).toEqual(['Scene 1', 'Scene 2'])
    expect(s.currentSceneId).toBe(id)
    expect(s.document.width).toBe(1920)
    expect(s.undoStack).toHaveLength(0)
    expect(s.selectedPathId).toBeNull()
    expect(s.view).toBeNull()
  })

  it('a new scene goes to the right of the last one (scenes side by side, Figma 324:6125)', () => {
    const store = createEditorStore(makeTestScene())
    const two = store.getState().addScene(blank(), 'Two')
    store.getState().addScene(blank(), 'Three')
    store.getState().switchScene(two)
    store.getState().addScene(blank(), 'Four')
    expect(store.getState().scenes.map((s) => s.name)).toEqual(['Scene 1', 'Two', 'Three', 'Four'])
  })

  it('switching scenes keeps each scene\'s own document, undo history and hidden paths', () => {
    const store = createEditorStore(makeTestScene())
    const first = store.getState().currentSceneId
    store.getState().edit(withBackground('#111111'))
    store.getState().toggleHidden('p1')
    const second = store.getState().addScene(blank())
    store.getState().edit(withBackground('#222222'))
    store.getState().edit(withBackground('#333333'))
    store.getState().switchScene(first)
    expect(store.getState().document.background).toBe('#111111')
    // the edit and the hide (hiding is an undo step since 4 Dec)
    expect(store.getState().undoStack).toHaveLength(2)
    expect(store.getState().hiddenPathIds.has('p1')).toBe(true)
    store.getState().undo()
    expect(store.getState().hiddenPathIds.has('p1')).toBe(false)
    store.getState().undo()
    expect(store.getState().document.background).not.toBe('#111111')
    store.getState().switchScene(second)
    expect(store.getState().document.background).toBe('#333333')
    expect(store.getState().undoStack).toHaveLength(2)
    expect(store.getState().hiddenPathIds.size).toBe(0)
    store.getState().undo()
    expect(store.getState().document.background).toBe('#222222')
  })

  it('switching clears the selection and the sub-tool, keeps the zoom (the row stays put), and is not an undo step', () => {
    const store = createEditorStore(makeTestScene())
    const first = store.getState().currentSceneId
    store.getState().addScene(blank())
    store.getState().selectPath('path-1')
    store.getState().setSubTool('pausePoint')
    store.getState().setView({ scale: 2, x: 0, y: 0 })
    store.getState().switchScene(first)
    const s = store.getState()
    expect([s.selectedPathId, s.subTool, s.undoStack.length]).toEqual([null, null, 0])
    expect(s.view?.scale).toBe(2)
    expect(s.view?.x).toBeLessThan(0) // the first scene is to the left of the second
  })

  it('a drag in progress is finished before the switch, in its own scene', () => {
    const store = createEditorStore(makeTestScene())
    const first = store.getState().currentSceneId
    store.getState().addScene(blank())
    store.getState().beginGesture()
    store.getState().edit(setSpeed('path-1', 90))
    store.getState().switchScene(first)
    expect(store.getState().gestureStart).toBeNull()
    const second = store.getState().projectScenes()[1]
    expect(second.scene.paths[0].motion.speed).toBe(90)
  })

  it('projectScenes gives every scene with its latest data; renaming changes only the name', () => {
    const store = createEditorStore(makeTestScene())
    store.getState().addScene(blank())
    store.getState().edit(withBackground('#ABCDEF'))
    store.getState().renameScene('scene-1', '  Intro  ')
    store.getState().renameScene('scene-1', '   ')
    const list = store.getState().projectScenes()
    expect(list.map((s) => s.name)).toEqual(['Intro', 'Scene 2'])
    expect(list[1].scene.background).toBe('#ABCDEF')
    expect(nextSceneName([{ name: 'Scene 1' }, { name: 'Scene 2' }])).toBe('Scene 3')
    expect(nextSceneName([{ name: 'Scene 2' }])).toBe('Scene 3')
  })

  it('switching to an unknown scene or to the one on the canvas does nothing', () => {
    const store = createEditorStore(makeTestScene())
    const before = store.getState()
    store.getState().switchScene('nope')
    store.getState().switchScene(before.currentSceneId)
    expect(store.getState()).toBe(before)
  })

  it('[PBT] edits in one scene never change another, and undo all in a scene gives its first state', () => {
    type Op = (s: EditorStoreApi, ids: string[]) => void
    const op: fc.Arbitrary<Op> = fc.oneof(
      fc.nat(2).map((k): Op => (s, ids) => s.getState().switchScene(ids[k % ids.length])),
      fc.integer({ min: 0, max: 100 }).map((v): Op => (s) => s.getState().edit(setSpeed('path-1', v))),
      fc.constantFrom('#111111', '#222222', '#333333').map((c): Op => (s) => s.getState().edit(withBackground(c))),
      fc.constant<Op>((s) => s.getState().undo()),
      fc.constant<Op>((s) => s.getState().redo()),
    )
    fc.assert(
      fc.property(fc.array(op, { maxLength: 40 }), (ops) => {
        const firstScenes = [blank(), blank(1920, 1080), blank(1080, 1080)]
        const store = createEditorStore(firstScenes[0])
        const ids = [store.getState().currentSceneId, store.getState().addScene(firstScenes[1]), store.getState().addScene(firstScenes[2])]
        // remember what each scene looks like when it is not on the canvas
        for (const o of ops) {
          const before = store.getState().projectScenes()
          const current = store.getState().currentSceneId
          o(store, ids)
          const after = store.getState().projectScenes()
          after.forEach((s, k) => {
            if (s.id !== current && s.id !== store.getState().currentSceneId) expect(s.scene).toBe(before[k].scene)
          })
        }
        for (const [k, id] of ids.entries()) {
          store.getState().switchScene(id)
          while (store.getState().undoStack.length > 0) store.getState().undo()
          expect(store.getState().document).toEqual(firstScenes[k])
        }
      }),
      { numRuns: 60 },
    )
  })
})

describe('deleting a scene (James, 2 Dec)', () => {
  it('the one on the canvas hands over to the scene before it; Undo puts it back with its history', () => {
    const store = createEditorStore(makeTestScene())
    const two = store.getState().addScene(blank(), 'Two')
    store.getState().edit(withBackground('#222222'))
    const three = store.getState().addScene(blank(), 'Three')
    store.getState().switchScene(two)
    expect(store.getState().deleteScene(two)).toBe(true)
    expect(store.getState().scenes.map((s) => s.id)).toEqual(['scene-1', three])
    expect(store.getState().currentSceneId).toBe('scene-1')
    expect(store.getState().restoreScene()).toBe(true)
    expect(store.getState().scenes.map((s) => s.id)).toEqual(['scene-1', two, three])
    expect(store.getState().currentSceneId).toBe(two)
    expect(store.getState().document.background).toBe('#222222')
    expect(store.getState().undoStack).toHaveLength(1)
    expect(store.getState().restoreScene()).toBe(false)
  })

  it('the last scene can go too (James, 3 Dec): a blank scene of the same size takes its place; Undo brings it back and the blank goes', () => {
    const store = createEditorStore(makeTestScene())
    const { width, height } = store.getState().document
    expect(store.getState().deleteScene('scene-1')).toBe(true)
    const st = store.getState()
    expect(st.scenes).toHaveLength(1)
    expect(st.currentSceneId).not.toBe('scene-1')
    expect(st.document).toEqual({ width, height, background: '#FFFFFF', paths: [], objects: [] })
    expect(st.scenes[0]?.name).toBe('Scene 1')
    expect(store.getState().restoreScene()).toBe(true)
    expect(store.getState().scenes.map((s) => s.id)).toEqual(['scene-1'])
    expect(store.getState().currentSceneId).toBe('scene-1')
  })

  it('a stand-in that was drawn on stays when the deleted scene comes back', () => {
    const store = createEditorStore(makeTestScene())
    store.getState().deleteScene('scene-1')
    store.getState().edit(withBackground('#111111'))
    store.getState().restoreScene()
    expect(store.getState().scenes).toHaveLength(2)
  })

  it('deleting another scene leaves the canvas where it is', () => {
    const store = createEditorStore(makeTestScene())
    const two = store.getState().addScene(blank(), 'Two')
    store.getState().switchScene('scene-1')
    store.getState().deleteScene(two)
    expect(store.getState().currentSceneId).toBe('scene-1')
    expect(store.getState().scenes).toHaveLength(1)
  })
})
