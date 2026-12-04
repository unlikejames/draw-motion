// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../render/testCtx'
import type { Scene } from '../render/scene'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import type { EditorStoreApi } from '../store/editorStore'
import { makePath } from '../engine/testHelpers'
import { pathFromCurve } from './draw/newPath'
import { squareCurve } from './draw/testShapes'
import { boundsOf } from './draw/transformPath'
import { PreviewCanvas } from './canvas/PreviewCanvas'
import { MotionStack } from './MotionStack'
import { RightPanel } from './panels/RightPanel'
import { keyAction, runKeyAction } from './useKeyboard'
import editorCss from './editor.css?raw'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// a square from 300,300 to 500,500 (with a pause and an object) on top; a line at y 800 from x 100 to 900 (with an object)
const square = { ...pathFromCurve('sq', squareCurve({ x: 400, y: 400 }, 200).anchors, true), pauses: [{ at: 0.3, seconds: 1 }] }
const line = makePath({ id: 'line', points: [{ x: 100, y: 800 }, { x: 900, y: 800 }] })
const base: Scene = {
  width: 1000,
  height: 1000,
  background: '#fff',
  paths: [square, line],
  objects: [
    { id: 'o', pathId: 'sq', kind: 'shape', shape: 'circle', size: 80, fill: '#000' },
    { id: 'p', pathId: 'line', kind: 'shape', shape: 'circle', size: 40, fill: '#000' },
  ],
}
const VIEW = { scale: 0.5, x: 100, y: 50 }
const at = (x: number, y: number) => ({ clientX: VIEW.x + x * VIEW.scale, clientY: VIEW.y + y * VIEW.scale })

function setup(scene: Scene = base): EditorStoreApi {
  const store = createEditorStore(scene)
  store.getState().setView(VIEW)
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
function drag(from: [number, number], to: [number, number], opts: { shiftKey?: boolean; check?: () => void } = {}) {
  const shiftKey = opts.shiftKey ?? false
  fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, shiftKey, ...at(...from) })
  for (let k = 1; k <= 4; k++) fireEvent.pointerMove(layer(), { pointerId: 1, shiftKey, ...at(from[0] + ((to[0] - from[0]) * k) / 4, from[1] + ((to[1] - from[1]) * k) / 4) })
  opts.check?.()
  fireEvent.pointerUp(layer(), { pointerId: 1, shiftKey, ...at(...to) })
}
const click = (x: number, y: number, shiftKey = false) => {
  fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, shiftKey, ...at(x, y) })
  fireEvent.pointerUp(layer(), { pointerId: 1, shiftKey, ...at(x, y) })
}
const pathOf = (store: EditorStoreApi, id: string) => {
  const p = store.getState().document.paths.find((q) => q.id === id)
  if (!p) throw new Error(`no path ${id}`)
  return p
}
const sizeOf = (store: EditorStoreApi, id: string) => {
  const o = store.getState().document.objects.find((q) => q.id === id)
  return o?.kind === 'shape' ? o.size : NaN
}
const both = (store: EditorStoreApi) => act(() => store.getState().selectPaths(['sq', 'line']))
const press = (key: string, over: Partial<{ metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; target: { tagName: string; type?: string } }> = {}) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  target: { tagName: 'BODY' },
  ...over,
})

describe('selection of several paths (store)', () => {
  it('one path fills both fields; two or more is a group with no single path', () => {
    const store = createEditorStore(base)
    const s = () => store.getState()
    expect(s().selectedPathIds).toEqual(['sq'])
    s().toggleSelectPath('line')
    expect(s().selectedPathIds).toEqual(['sq', 'line'])
    expect(s().selectedPathId).toBeNull()
    s().toggleSelectPath('sq')
    expect(s().selectedPathIds).toEqual(['line'])
    expect(s().selectedPathId).toBe('line')
    s().selectPaths(['sq', 'nope', 'line'])
    expect(s().selectedPathIds).toEqual(['sq', 'line'])
    s().selectPath(null)
    expect(s().selectedPathIds).toEqual([])
    expect(s().undoStack).toHaveLength(0) // selection is never an undo step
  })

  it('Cmd/Ctrl+A selects every visible path; undo keeps the group', () => {
    const store = createEditorStore(base)
    const s = () => store.getState()
    s().toggleHidden('line')
    s().selectAllPaths()
    expect(s().selectedPathIds).toEqual(['sq'])
    s().toggleHidden('line')
    s().selectAllPaths()
    expect(s().selectedPathIds).toEqual(['sq', 'line'])
    s().edit((scene) => ({ ...scene, background: '#000' }))
    s().undo()
    expect(s().selectedPathIds).toEqual(['sq', 'line'])
  })
})

describe('keyboard delete and select all', () => {
  it('maps Delete, Backspace and Cmd/Ctrl+A; leaves them alone while typing', () => {
    expect(keyAction(press('Delete'))).toBe('delete')
    expect(keyAction(press('Backspace'))).toBe('delete')
    expect(keyAction(press('a', { metaKey: true }))).toBe('selectAll')
    expect(keyAction(press('A', { ctrlKey: true }))).toBe('selectAll')
    expect(keyAction(press('a'))).toBeNull()
    for (const target of [{ tagName: 'INPUT', type: 'text' }, { tagName: 'INPUT', type: 'number' }, { tagName: 'TEXTAREA' }]) {
      expect(keyAction(press('Backspace', { target }))).toBeNull()
      expect(keyAction(press('Delete', { target }))).toBeNull()
      expect(keyAction(press('a', { metaKey: true, target }))).toBeNull()
    }
  })

  it('Delete removes the selected path with its objects; one undo brings both back', () => {
    const store = createEditorStore(base)
    const s = () => store.getState()
    expect(runKeyAction('delete', store)).toBe(true)
    expect(s().document.paths.map((p) => p.id)).toEqual(['line'])
    expect(s().document.objects.map((o) => o.id)).toEqual(['p'])
    expect(s().selectedPathIds).toEqual([])
    s().undo()
    expect(s().document).toEqual(base)
  })

  it('Delete removes every path of a group in one undo step', () => {
    const store = createEditorStore(base)
    const s = () => store.getState()
    runKeyAction('selectAll', store)
    runKeyAction('delete', store)
    expect(s().document.paths).toEqual([])
    expect(s().document.objects).toEqual([])
    expect(s().undoStack).toHaveLength(1)
    s().undo()
    expect(s().document).toEqual(base)
  })

  it('with a pause marker selected, Delete removes only that pause', () => {
    const store = createEditorStore(base)
    const s = () => store.getState()
    s().selectPause({ pathId: 'sq', index: 0 })
    runKeyAction('delete', store)
    expect(pathOf(store, 'sq').pauses).toEqual([])
    expect(s().document.paths).toHaveLength(2)
    expect(s().selectedPause).toBeNull()
    s().undo()
    expect(pathOf(store, 'sq').pauses).toHaveLength(1)
  })

  it('nothing selected: Delete leaves the key to the browser; Escape clears a group', () => {
    const store = createEditorStore(base)
    const s = () => store.getState()
    s().selectPaths(['sq', 'line'])
    expect(runKeyAction('escape', store)).toBe(true)
    expect(s().selectedPathIds).toEqual([])
    expect(runKeyAction('delete', store)).toBe(false)
    expect(s().undoStack).toHaveLength(0)
  })
})

describe('Move tool: selection rectangle and Shift-click', () => {
  it('dragging on empty scene draws a thin black rectangle with a light grey fill and selects the paths it touches', () => {
    const store = setup()
    drag([50, 50], [600, 600], { check: () => expect(screen.getByTestId('marquee')).toBeTruthy() })
    expect(screen.queryByTestId('marquee')).toBeNull()
    expect(store.getState().selectedPathIds).toEqual(['sq'])
    drag([50, 50], [600, 850]) // now the line at y 800 is touched too, though neither end is inside
    expect(store.getState().selectedPathIds).toEqual(['sq', 'line'])
    expect(store.getState().undoStack).toHaveLength(0)
    expect(editorCss).toMatch(/\.dm-marquee\s*{[^}]*border:\s*1px solid #000000;[^}]*background:\s*rgba\(168, 162, 158, 0\.18\)/)
  })

  it('a rectangle that touches nothing clears the selection; Shift adds to it; a click on empty space clears a group', () => {
    const store = setup()
    drag([50, 50], [150, 150])
    expect(store.getState().selectedPathIds).toEqual([])
    click(500, 800)
    drag([50, 600], [950, 900], { shiftKey: true })
    expect(store.getState().selectedPathIds).toEqual(['line'])
    drag([50, 50], [350, 350], { shiftKey: true })
    expect(store.getState().selectedPathIds).toEqual(['line', 'sq'])
    click(50, 950)
    expect(store.getState().selectedPathIds).toEqual([])
  })

  it('Shift-click on a line adds its path to the selection or takes it out', () => {
    const store = setup()
    click(500, 800, true)
    expect(store.getState().selectedPathIds).toEqual(['sq', 'line'])
    click(500, 800, true)
    expect(store.getState().selectedPathIds).toEqual(['sq'])
  })
})

describe('Move tool: one box round a group', () => {
  it('draws one box round all selected paths', () => {
    const store = setup()
    both(store)
    const box = screen.getByTestId('move-box')
    expect(box.getAttribute('aria-label')).toMatch(/^2 paths selected/)
    // round the paths and their objects as drawn (James, 4 Dec): the circle of 80 at the square's start (300,300) and the circle
    // of 40 at the line's start (100,800) widen the paths' 100..900 x 300..800 to 80..900 x 260..820; scale 0.5, offset 100,50
    expect(Number(box.getAttribute('x'))).toBeCloseTo(100 + 80 * 0.5)
    expect(Number(box.getAttribute('y'))).toBeCloseTo(50 + 260 * 0.5)
    expect(Number(box.getAttribute('width'))).toBeCloseTo(820 * 0.5)
    expect(Number(box.getAttribute('height'))).toBeCloseTo(560 * 0.5)
  })

  it('dragging a selected line moves every path of the group, in one undo step', () => {
    const store = setup()
    both(store)
    drag([500, 800], [550, 850])
    expect(boundsOf(pathOf(store, 'sq').points)).toEqual({ left: 350, top: 350, right: 550, bottom: 550 })
    expect(boundsOf(pathOf(store, 'line').points)).toEqual({ left: 150, top: 850, right: 950, bottom: 850 })
    expect(store.getState().undoStack).toHaveLength(1)
    act(() => store.getState().undo())
    expect(store.getState().document).toEqual(base)
    expect(store.getState().selectedPathIds).toEqual(['sq', 'line'])
  })

  it('a corner resizes the whole group with its objects; the opposite corner stays', () => {
    const store = setup()
    both(store)
    // the box's bottom-right corner (900,820) dragged right: everything scales about its top-left corner (80,260)
    drag([900, 820], [1300, 820])
    const k = sizeOf(store, 'o') / 80
    expect(k).toBeGreaterThan(1.3)
    expect(sizeOf(store, 'p')).toBeCloseTo(40 * k)
    const line = boundsOf(pathOf(store, 'line').points)!
    expect(line.left).toBeCloseTo(80 + 20 * k)
    expect(line.right).toBeCloseTo(80 + 820 * k)
    expect(line.top).toBeCloseTo(260 + 540 * k)
    const sq = boundsOf(pathOf(store, 'sq').points)!
    expect(sq.left).toBeCloseTo(80 + 220 * k)
    expect(sq.top).toBeCloseTo(260 + 40 * k)
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('an edge stretches every path; objects keep their size', () => {
    const store = setup()
    both(store)
    // the box's right edge (x 900) dragged 400 right: everything stretches from its left edge (x 80, the line's object)
    drag([916, 550], [1316, 550])
    const sx = 1220 / 820
    const line = boundsOf(pathOf(store, 'line').points)!
    expect(line.left).toBeCloseTo(80 + 20 * sx)
    expect(line.right).toBeCloseTo(80 + 820 * sx)
    expect(line.top).toBeCloseTo(800)
    const sq = boundsOf(pathOf(store, 'sq').points)!
    expect(sq.left).toBeCloseTo(80 + 220 * sx)
    expect(sq.right).toBeCloseTo(80 + 420 * sx)
    expect(sq.top).toBeCloseTo(300)
    expect(sq.bottom).toBeCloseTo(500)
    expect(sizeOf(store, 'o')).toBe(80)
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('just outside a corner rotates the whole group about its centre, in one undo step', () => {
    const store = setup()
    both(store)
    const before = store.getState().document
    drag([930, 830], [500, 1100])
    expect(pathOf(store, 'sq').rotation).toBeDefined()
    expect(pathOf(store, 'line').rotation).toBeCloseTo(pathOf(store, 'sq').rotation ?? NaN)
    expect(store.getState().undoStack).toHaveLength(1)
    act(() => store.getState().undo())
    expect(store.getState().document).toEqual(before)
  })
})

describe('Paths list and right panel with a group', () => {
  it('every selected row has the purple tint; Shift-click on a row adds or removes it', () => {
    const store = setup()
    const row = (id: string) => document.querySelector(`[data-path-id="${id}"]`) as HTMLElement
    fireEvent.click(row('line').querySelector('.dm-row__select') as HTMLElement, { shiftKey: true })
    expect(store.getState().selectedPathIds).toEqual(['sq', 'line'])
    expect(row('sq').classList.contains('dm-row--selected')).toBe(true)
    expect(row('line').classList.contains('dm-row--selected')).toBe(true)
    fireEvent.click(row('sq').querySelector('.dm-row__select') as HTMLElement, { shiftKey: true })
    expect(store.getState().selectedPathIds).toEqual(['line'])
    expect(row('sq').classList.contains('dm-row--selected')).toBe(false)
  })

  it('shows "2 paths selected" and a Delete button that removes them all in one undo step', () => {
    const store = setup()
    both(store)
    expect(screen.getByRole('heading', { name: '2 paths selected' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(store.getState().document.paths).toEqual([])
    expect(store.getState().document.objects).toEqual([])
    expect(store.getState().undoStack).toHaveLength(1)
    act(() => store.getState().undo())
    expect(store.getState().document).toEqual(base)
  })
})
