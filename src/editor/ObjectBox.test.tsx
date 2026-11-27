// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makePath } from '../engine/testHelpers'
import { createFakeCtx } from '../render/testCtx'
import type { MotionObject, Scene } from '../render/scene'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import type { EditorStoreApi } from '../store/editorStore'
import { PreviewCanvas } from './canvas/PreviewCanvas'
import { MotionStack } from './MotionStack'
import { RightPanel } from './panels/RightPanel'
import { objectBox, objectBoxHit, resizedObject, turnedRotation } from './draw/objectBox'
import { keyAction, runKeyAction } from './useKeyboard'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// One straight path from 100,500 to 900,500 with no smoothing; at t = 0 its first object sits at the start, upright.
const path = makePath({ id: 'a', points: [{ x: 100, y: 500 }, { x: 900, y: 500 }], motion: { faceDirection: false, smoothness: 0, spacing: 0 } })
const square: MotionObject = { id: 'sq', pathId: 'a', kind: 'shape', shape: 'square', size: 100, fill: '#6366F1', name: 'Square' }
const photo: MotionObject = { id: 'ph', pathId: 'a', kind: 'image', imageId: 'img', width: 200, height: 100, name: 'Shoe' }
const base: Scene = { width: 1000, height: 1000, background: '#fff', paths: [path], objects: [square] }
const VIEW = { scale: 0.5, x: 100, y: 50 }
const at = (x: number, y: number) => ({ clientX: VIEW.x + x * VIEW.scale, clientY: VIEW.y + y * VIEW.scale })
// the box hugs the object (James, 2026-11-27; BOX_PAD_PX is 0): the square's corners are at 100 ± 50, 500 ± 50. The grab and
// rotate areas still reach 8 screen px (16 scene units at 0.5) outside it.
const PAD = 0

function setup(scene: Scene = base): EditorStoreApi {
  const store = createEditorStore(scene)
  store.getState().setView(VIEW)
  store.getState().setPlaying(false)
  render(
    <EditorStoreProvider store={store}>
      <PreviewCanvas loadImages={() => Promise.resolve()} />
      <MotionStack />
      <RightPanel />
    </EditorStoreProvider>,
  )
  return store
}
const layer = () => screen.getByTestId('draw-surface')
function drag(from: [number, number], to: [number, number], shiftKey = false) {
  fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, ...at(...from) })
  for (let k = 1; k <= 4; k++) fireEvent.pointerMove(layer(), { pointerId: 1, shiftKey, ...at(from[0] + ((to[0] - from[0]) * k) / 4, from[1] + ((to[1] - from[1]) * k) / 4) })
  fireEvent.pointerUp(layer(), { pointerId: 1, shiftKey, ...at(...to) })
}
const click = (x: number, y: number) => {
  fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, ...at(x, y) })
  fireEvent.pointerUp(layer(), { pointerId: 1, ...at(x, y) })
}
const obj = (store: EditorStoreApi, id = 'sq') => store.getState().document.objects.find((o) => o.id === id) as MotionObject

describe('object box maths', () => {
  it('the box sits round the object where it is drawn, turned with it', () => {
    const box = objectBox(base, 'sq', 0, 0.5)
    expect(box).toMatchObject({ center: { x: 100, y: 500 }, hw: 50 + PAD, hh: 50 + PAD, angle: 0 })
    const turned = objectBox({ ...base, objects: [{ ...square, rotation: 90 }] }, 'sq', 0, 0.5)
    expect(turned?.angle).toBeCloseTo(Math.PI / 2)
    expect(objectBox(base, 'nope', 0, 1)).toBeNull()
  })

  it('hits: a corner resizes, just outside a corner rotates, inside keeps it; no edges', () => {
    const box = objectBox(base, 'sq', 0, 0.5)
    if (!box) throw new Error('no box')
    expect(objectBoxHit({ x: 150, y: 550 }, box, 0.5)).toEqual({ kind: 'corner', corner: 2 })
    expect(objectBoxHit({ x: 50, y: 450 }, box, 0.5)).toEqual({ kind: 'corner', corner: 0 })
    // the grab area still reaches 16 scene units (8 screen px) outside the hugging box
    expect(objectBoxHit({ x: 164, y: 500 }, box, 0.5)).toEqual({ kind: 'inside' })
    expect(objectBoxHit({ x: 186, y: 586 }, box, 0.5)).toEqual({ kind: 'rotate' })
    expect(objectBoxHit({ x: 100, y: 500 }, box, 0.5)).toEqual({ kind: 'inside' })
    expect(objectBoxHit({ x: 400, y: 500 }, box, 0.5)).toBeNull()
  })

  it('a picture keeps its proportions; a shape stretches width and height apart', () => {
    const box = { center: { x: 0, y: 0 }, hw: 100 + PAD, hh: 50 + PAD, angle: 0 }
    expect(resizedObject(photo, box, { x: 200 + PAD, y: 10 }, PAD)).toMatchObject({ width: 400, height: 200 })
    expect(resizedObject(square, { ...box, hw: 50 + PAD, hh: 50 + PAD }, { x: 100 + PAD, y: 25 + PAD }, PAD)).toMatchObject({ size: 200, height: 50 })
  })

  it('property: a resized picture always keeps its proportions', () => {
    fc.assert(
      fc.property(fc.double({ min: -2000, max: 2000, noNaN: true }), fc.double({ min: -2000, max: 2000, noNaN: true }), (x, y) => {
        const box = { center: { x: 0, y: 0 }, hw: 100 + PAD, hh: 50 + PAD, angle: 0 }
        const o = resizedObject(photo, box, { x, y }, PAD)
        return o.kind === 'image' && Math.abs(o.width - 2 * o.height) < 1e-6 * Math.max(1, o.width)
      }),
    )
  })

  it('a turn adds to the rotation; Shift lands it on 15 degrees', () => {
    expect(turnedRotation(10, Math.PI / 2, false)).toBeCloseTo(100)
    expect(turnedRotation(10, 0.3, true)).toBe(30)
  })
})

describe('selecting an object on the canvas (R4.1)', () => {
  it('a click on an object selects it and its path, and its box replaces the path box', () => {
    const store = setup()
    // the square sits on the line's start, where the hugging box's corner handle now is; away from the handle the object wins
    click(130, 540)
    expect(store.getState().selectedObjectId).toBe('sq')
    expect(store.getState().selectedPathId).toBe('a')
    expect(screen.getByLabelText('Selected object')).toBeTruthy()
    const box = screen.getByTestId('move-box')
    expect(box.getAttribute('aria-label')).toMatch(/^Square:/)
    // exactly the square: 100 scene units wide at 0.5 = 50 screen px, starting at 100 + 50 * 0.5
    expect(Number(box.getAttribute('width'))).toBeCloseTo(50)
    expect(Number(box.getAttribute('x'))).toBeCloseTo(125)
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('a click on the line or on empty space goes back to the path, or to nothing', () => {
    const store = setup()
    click(130, 540)
    click(600, 500) // the line, away from the object
    expect(store.getState().selectedObjectId).toBeNull()
    expect(store.getState().selectedPathId).toBe('a')
    click(130, 540)
    click(500, 900)
    expect(store.getState().selectedObjectId).toBeNull()
    expect(store.getState().selectedPathId).toBeNull()
  })

  it('clicking its tile selects it, and its card replaces the Path panel', () => {
    const store = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Select Square' }))
    expect(store.getState().selectedObjectId).toBe('sq')
    expect(screen.getByRole('heading', { level: 2, name: 'Square' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Objects' })).toBeNull()
  })
})

describe('resizing and turning an object (R4.3, R4.4, R4.6)', () => {
  it('dragging a corner resizes a shape from its centre, width and height apart, in one undo step', () => {
    const store = setup()
    click(130, 540)
    drag([150, 550], [200, 525]) // the corner goes 50 right and 25 up: twice as wide, half as high
    expect(obj(store)).toMatchObject({ size: 200, height: 50 })
    expect(store.getState().undoStack).toHaveLength(1)
    act(() => store.getState().undo())
    expect(store.getState().document).toEqual(base)
    expect(store.getState().selectedObjectId).toBe('sq')
  })

  it('a picture keeps its proportions when a corner is dragged', () => {
    const store = setup({ ...base, objects: [photo] })
    act(() => store.getState().selectObject('ph'))
    drag([200, 550], [300, 550])
    expect(obj(store, 'ph')).toMatchObject({ width: 400, height: 200 })
  })

  it('dragging just outside a corner turns it; Shift snaps; one undo step; the path does not move', () => {
    const store = setup()
    click(130, 540)
    const before = store.getState().document.paths
    drag([186, 586], [14, 586], true) // a quarter turn about the centre, snapped
    expect(obj(store).rotation).toBe(90)
    expect(store.getState().document.paths).toBe(before)
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('the preview holds still during the drag and plays again after', () => {
    const store = setup()
    click(130, 540)
    act(() => store.getState().setPlaying(true))
    fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, ...at(150, 550) })
    expect(store.getState().playing).toBe(false)
    fireEvent.pointerUp(layer(), { pointerId: 1, ...at(150, 550) })
    expect(store.getState().playing).toBe(true)
  })
})

describe('keyboard on the selected object (R4.8)', () => {
  it('+ and - size it, [ and ] turn it, one undo step each; nothing selected leaves the keys alone', () => {
    const store = createEditorStore(base)
    const press = (key: string) => keyAction({ key, metaKey: false, ctrlKey: false, shiftKey: key === '+', target: { tagName: 'BODY' } })
    expect(press('+')).toBe('bigger')
    expect(press(']')).toBe('turnRight')
    expect(runKeyAction('bigger', store)).toBe(false) // nothing selected
    store.getState().selectObject('sq')
    runKeyAction('bigger', store)
    const sized = obj(store)
    expect(sized.kind === 'shape' && sized.size).toBeCloseTo(110)
    runKeyAction('turnLeft', store)
    expect(obj(store).rotation).toBe(-15)
    expect(store.getState().undoStack).toHaveLength(2)
    expect(keyAction({ key: '-', metaKey: true, ctrlKey: false, shiftKey: false, target: { tagName: 'BODY' } })).toBeNull() // zoom
    expect(keyAction({ key: '[', metaKey: false, ctrlKey: false, shiftKey: false, target: { tagName: 'INPUT', type: 'text' } })).toBeNull()
  })
})
