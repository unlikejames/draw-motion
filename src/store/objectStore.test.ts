import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { makePath } from '../engine/testHelpers'
import type { MotionObject, Scene } from '../render/scene'
import { contrast, luminance } from '../editor/colour'
import { runKeyAction } from '../editor/useKeyboard'
import { createEditorStore } from './editorStore'
import {
  MAX_FONT_SIZE,
  MAX_OBJECTS_PER_PATH,
  MAX_SIDE,
  MAX_TEXT_LENGTH,
  MIN_SIDE,
  addObject,
  clampObject,
  freeObjectId,
  newImageObject,
  newShapeObject,
  newTextObject,
  removeObject,
  updateObject,
} from './objectEdits'

const shape = (id: string, pathId = 'a'): MotionObject => ({ id, pathId, kind: 'shape', shape: 'circle', size: 80, fill: '#000' })
const scene: Scene = {
  width: 1080,
  height: 1920,
  background: '#fff',
  paths: [makePath({ id: 'a' }), { ...makePath({ id: 'b' }), pauses: [{ at: 0.5, seconds: 1, overrides: { x: { stops: false } } }] }],
  objects: [shape('x', 'b'), shape('y', 'a'), shape('z', 'b')],
}
const s0 = () => createEditorStore(scene)

describe('object edits', () => {
  it('addObject puts the new object at the end of its path train', () => {
    const next = addObject(shape('n', 'b'))(scene)
    expect(next.objects.filter((o) => o.pathId === 'b').map((o) => o.id)).toEqual(['x', 'z', 'n'])
    expect(addObject(shape('n', 'nope'))(scene)).toBe(scene) // no such path
    expect(addObject(shape('x', 'b'))(scene)).toBe(scene) // id taken
  })

  it('a path takes at most 12 objects', () => {
    let s: Scene = { ...scene, objects: [] }
    for (let i = 0; i < 20; i++) s = addObject(shape(`o${i}`))(s)
    expect(s.objects).toHaveLength(MAX_OBJECTS_PER_PATH)
  })

  it('removeObject drops the object and its pause hold; unknown ids give the same scene', () => {
    const next = removeObject('x')(scene)
    expect(next.objects.map((o) => o.id)).toEqual(['y', 'z'])
    expect(next.paths[1]?.pauses[0]).toEqual({ at: 0.5, seconds: 1 })
    expect(removeObject('nope')(scene)).toBe(scene)
  })

  it('updateObject keeps the id, kind and path, and clamps the numbers', () => {
    const next = updateObject('y', { size: 99999, rotation: 370, pathId: 'b', kind: 'text' })(scene)
    expect(next.objects[1]).toEqual({ ...shape('y', 'a'), size: MAX_SIDE, rotation: 10 })
    expect(updateObject('y', { size: 80 })(scene)).toBe(scene)
    expect(updateObject('nope', { size: 10 })(scene)).toBe(scene)
  })

  it('clamps text to 8-400 and one line of 40 letters; rotation 0 is left out', () => {
    const t = clampObject({ id: 't', pathId: 'a', kind: 'text', text: `a\nb${'c'.repeat(60)}`, fontSize: 2, fontWeight: 700, fill: '#fff', rotation: 360 })
    expect(t).toMatchObject({ fontSize: 8 })
    expect(t.kind === 'text' && t.text.length).toBe(MAX_TEXT_LENGTH)
    expect(t.kind === 'text' && t.text.startsWith('a b')).toBe(true)
    expect('rotation' in t).toBe(false)
    if (t.kind !== 'text') throw new Error('unreachable')
    expect(clampObject({ ...t, fontSize: 9999 })).toMatchObject({ fontSize: MAX_FONT_SIZE })
  })

  it('property: a clamped picture keeps its proportions and stays in 8-4096 when it can', () => {
    fc.assert(
      fc.property(fc.double({ min: 1, max: 20000, noNaN: true }), fc.double({ min: 1, max: 20000, noNaN: true }), (w, h) => {
        const o = clampObject({ id: 'i', pathId: 'a', kind: 'image', imageId: 'img', width: w, height: h })
        if (o.kind !== 'image') return false
        const sameShape = Math.abs(o.width / o.height - w / h) < 1e-6 * (w / h)
        const fits = Math.max(o.width, o.height) <= MAX_SIDE + 1e-9
        const bigEnough = Math.min(o.width, o.height) >= MIN_SIDE - 1e-9 || Math.max(o.width, o.height) >= MAX_SIDE - 1e-9
        return sameShape && fits && bigEnough
      }),
    )
  })

  it('new objects: blue square named in turn, "Text" bold dark #17121F 48, picture a quarter of the shorter side', () => {
    expect(newShapeObject(scene, 'a', 'q')).toMatchObject({ kind: 'shape', shape: 'square', fill: '#6366F1', name: 'Square', size: 216 })
    const two = { ...scene, objects: [...scene.objects, newShapeObject(scene, 'a', 'q')] }
    expect(newShapeObject(two, 'a', 'r').name).toBe('Square 2')
    expect(newTextObject('a', 't')).toMatchObject({ text: 'Text', fontWeight: 700, fill: '#17121F', fontSize: 48 })
    // readable on the scene's background: dark on light, white on dark, and for a gradient the colour that reads on both ends
    expect(newTextObject('a', 't', '#FFFFFF')).toMatchObject({ fill: '#17121F' })
    expect(newTextObject('a', 't', '#101010')).toMatchObject({ fill: '#FFFFFF' })
    expect(newTextObject('a', 't', { kind: 'linear', angle: 90, from: '#101010', to: '#202020' })).toMatchObject({ fill: '#FFFFFF' })
    const img = newImageObject(scene, 'a', 'i', { imageId: 'img', width: 400, height: 200, fileName: 'sneaker-orange.png' })
    expect(img).toMatchObject({ width: 270, height: 135, name: 'Sneaker orange' })
    expect(freeObjectId(scene)).toBe('obj-4')
  })
})

describe('objects in the store', () => {
  it('addObject is one undo step, selects the object and its path', () => {
    const store = s0()
    expect(store.getState().addObject(shape('n', 'b'))).toBe(true)
    const s = store.getState()
    expect(s.selectedObjectId).toBe('n')
    expect(s.selectedPathId).toBe('b')
    expect(s.undoStack).toHaveLength(1)
    s.undo()
    expect(store.getState().document).toEqual(scene)
    expect(store.getState().selectedObjectId).toBeNull()
    store.getState().redo()
    expect(store.getState().selectedObjectId).toBeNull() // redo keeps what was selected: the path
  })

  it('a full path refuses the object and keeps the selection', () => {
    const store = createEditorStore({ ...scene, objects: Array.from({ length: 12 }, (_, i) => shape(`o${i}`)) })
    expect(store.getState().addObject(shape('n'))).toBe(false)
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('selectObject selects its path too; selecting a path, a pause or another scene clears it', () => {
    const store = s0()
    const s = () => store.getState()
    s().selectObject('z')
    expect(s().selectedPathId).toBe('b')
    expect(s().selectedObjectId).toBe('z')
    s().selectPath('b') // the path's line or the "‹ Path n" button
    expect(s().selectedObjectId).toBeNull()
    s().selectObject('z')
    s().selectPause({ pathId: 'b', index: 0 })
    expect(s().selectedObjectId).toBeNull()
    s().selectObject('z')
    s().toggleSelectPath('a')
    expect(s().selectedObjectId).toBeNull()
    s().selectObject('nope')
    expect(s().selectedObjectId).toBeNull()
    s().selectObject('z')
    s().addScene({ ...scene })
    expect(s().selectedObjectId).toBeNull()
    expect(s().undoStack).toHaveLength(0) // selection is never an undo step
  })

  it('removeObject is one undo step; undo brings it back', () => {
    const store = s0()
    store.getState().selectObject('z')
    store.getState().removeObject('z')
    expect(store.getState().document.objects.map((o) => o.id)).toEqual(['x', 'y'])
    expect(store.getState().selectedObjectId).toBeNull()
    expect(store.getState().selectedPathId).toBe('b')
    store.getState().undo()
    expect(store.getState().document).toEqual(scene)
  })

  it('an edit to the selected object keeps it selected after undo', () => {
    const store = s0()
    store.getState().selectObject('y')
    store.getState().edit(updateObject('y', { size: 120 }))
    store.getState().undo()
    expect(store.getState().selectedObjectId).toBe('y')
  })

  it('Delete removes the selected object (not its path); Escape goes back to the path', () => {
    const store = s0()
    store.getState().selectObject('x')
    expect(runKeyAction('escape', store)).toBe(true)
    expect(store.getState().selectedObjectId).toBeNull()
    expect(store.getState().selectedPathId).toBe('b')
    store.getState().selectObject('x')
    runKeyAction('delete', store)
    expect(store.getState().document.paths).toHaveLength(2)
    expect(store.getState().document.objects.map((o) => o.id)).toEqual(['y', 'z'])
    expect(store.getState().undoStack).toHaveLength(1)
  })
})

describe('a new text can be read on its scene', () => {
  it('[PBT] on any plain background the new text colour has at least 4.5:1 contrast', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffff }), (n) => {
        const bg = `#${n.toString(16).padStart(6, '0')}`
        const t = newTextObject('a', 't', bg)
        if (t.kind !== 'text') return false
        return contrast(luminance(t.fill as string), luminance(bg)) >= 4.5
      }),
    )
  })
})
