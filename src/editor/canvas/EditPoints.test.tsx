// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../../render/testCtx'
import type { Scene } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import type { EditorStoreApi } from '../../store/editorStore'
import { pathFromCurve } from '../draw/newPath'
import { shapeCurve } from '../draw/shapes'
import { runKeyAction } from '../useKeyboard'
import { PreviewCanvas } from './PreviewCanvas'
import { HANDLE_R, POINT_PX } from './MoveLayer'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// an open curve: corner at 100,500, smooth at 400,300 (handles 100 long), corner at 700,500
const curve = pathFromCurve(
  'c',
  [
    { p: { x: 100, y: 500 }, smooth: false },
    { p: { x: 400, y: 300 }, in: { x: -100, y: 0 }, out: { x: 100, y: 0 }, smooth: true },
    { p: { x: 700, y: 500 }, smooth: false },
  ],
  false,
)
const withPause = { ...curve, pauses: [{ at: 0.5, seconds: 1 }] }
const square = pathFromCurve('sq', shapeCurve('square', { x: 500, y: 800 }, 100).anchors, true)
const base: Scene = { width: 1000, height: 1000, background: '#fff', paths: [withPause, square], objects: [] }
const VIEW = { scale: 0.5, x: 100, y: 50 }
const at = (x: number, y: number) => ({ clientX: VIEW.x + x * VIEW.scale, clientY: VIEW.y + y * VIEW.scale })

function setup(): EditorStoreApi {
  const store = createEditorStore(base)
  store.getState().setView(VIEW)
  render(
    <EditorStoreProvider store={store}>
      <PreviewCanvas loadImages={() => Promise.resolve()} />
    </EditorStoreProvider>,
  )
  return store
}
const layer = () => screen.getByTestId('draw-surface')
function drag(from: [number, number], to: [number, number], opts: { alt?: boolean } = {}) {
  fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, altKey: !!opts.alt, ...at(...from) })
  for (let k = 1; k <= 4; k++) fireEvent.pointerMove(layer(), { pointerId: 1, ...at(from[0] + ((to[0] - from[0]) * k) / 4, from[1] + ((to[1] - from[1]) * k) / 4) })
  fireEvent.pointerUp(layer(), { pointerId: 1, ...at(...to) })
}
const click = (x: number, y: number, alt = false) => {
  fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, altKey: alt, ...at(x, y) })
  fireEvent.pointerUp(layer(), { pointerId: 1, ...at(x, y) })
}
const anchors = (store: EditorStoreApi, id = 'c') => store.getState().document.paths.find((p) => p.id === id)?.source?.anchors ?? []

describe('editing points (Figma 07)', () => {
  it('shows the selected path\'s points as 10px squares, and the handles of the selected point only', () => {
    const store = setup()
    expect(screen.getAllByTestId(/^point-/)).toHaveLength(3)
    const p = screen.getByTestId('point-1')
    expect(Number(p.getAttribute('width'))).toBe(POINT_PX)
    expect(Number(p.getAttribute('x')) + POINT_PX / 2).toBe(VIEW.x + 400 * VIEW.scale)
    expect(screen.queryByTestId('handle-out')).toBeNull()
    click(400, 300)
    expect(store.getState().selectedPoint).toEqual({ pathId: 'c', index: 1 })
    expect(screen.getByTestId('point-1').getAttribute('class')).toContain('dm-point--selected')
    const dot = screen.getByTestId('handle-out').querySelector('circle')
    expect(Number(dot?.getAttribute('r'))).toBe(HANDLE_R)
    expect(Number(dot?.getAttribute('cx'))).toBe(VIEW.x + 500 * VIEW.scale)
  })

  it('dragging a point moves it with its handles, in one undo step; pause fractions stay', () => {
    const store = setup()
    drag([400, 300], [420, 250])
    const a = anchors(store)[1]
    expect(a.p).toEqual({ x: 420, y: 250 })
    expect(a.out).toEqual({ x: 100, y: 0 })
    expect(store.getState().document.paths[0].pauses).toEqual(withPause.pauses)
    expect(store.getState().undoStack).toHaveLength(1)
    expect(store.getState().document.paths[0].points[0]).toEqual({ x: 100, y: 500 })
  })

  it('dragging a handle of a smooth point bends the curve and turns the other handle to stay in line', () => {
    const store = setup()
    click(400, 300)
    drag([500, 300], [500, 400])
    const a = anchors(store)[1]
    expect(a.out).toEqual({ x: 100, y: 100 })
    expect(a.in?.x).toBeCloseTo(-100 / Math.SQRT2, 6)
    expect(a.in?.y).toBeCloseTo(-100 / Math.SQRT2, 6)
    expect(a.smooth).toBe(true)
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('Alt-dragging a handle breaks the pair: the other handle stays and the point becomes a corner', () => {
    const store = setup()
    click(400, 300)
    drag([500, 300], [500, 400], { alt: true })
    const a = anchors(store)[1]
    expect(a.out).toEqual({ x: 100, y: 100 })
    expect(a.in).toEqual({ x: -100, y: 0 })
    expect(a.smooth).toBe(false)
  })

  it('Alt-clicking a point switches it between corner and smooth, one undo step each', () => {
    const store = setup()
    click(100, 500, true)
    expect(anchors(store)[0].smooth).toBe(true)
    click(100, 500, true)
    expect(anchors(store)[0].smooth).toBe(false)
    expect(store.getState().undoStack).toHaveLength(2)
  })

  it('Delete removes the selected point, Escape clears the point but keeps the path', () => {
    const store = setup()
    click(400, 300)
    act(() => void runKeyAction('removePoint', store))
    expect(anchors(store)).toHaveLength(2)
    click(700, 500)
    act(() => void runKeyAction('escape', store))
    expect(store.getState().selectedPoint).toBeNull()
    expect(store.getState().selectedPathId).toBe('c')
  })

  it('a path never goes below its minimum number of points', () => {
    const store = setup()
    click(400, 300)
    act(() => void runKeyAction('removePoint', store))
    click(100, 500)
    act(() => void runKeyAction('removePoint', store))
    expect(anchors(store)).toHaveLength(2)
  })

  it('points are reached by keyboard: Tab focuses a point and selects it, arrows move it 1, or 10 with Shift', () => {
    const store = setup()
    const p = screen.getByTestId('point-2')
    expect(p.getAttribute('tabindex')).toBe('0')
    expect(p.getAttribute('aria-label')).toBe('Point 3 of 3, corner: arrow keys move it')
    act(() => p.focus())
    expect(store.getState().selectedPoint).toEqual({ pathId: 'c', index: 2 })
    fireEvent.keyDown(p, { key: 'ArrowLeft' })
    fireEvent.keyDown(p, { key: 'ArrowUp', shiftKey: true })
    expect(anchors(store)[2].p).toEqual({ x: 699, y: 490 })
    expect(store.getState().undoStack).toHaveLength(2)
  })

  it('the point selection survives undo when the point is still there', () => {
    const store = setup()
    drag([400, 300], [420, 250])
    act(() => store.getState().undo())
    expect(store.getState().selectedPoint).toEqual({ pathId: 'c', index: 1 })
    expect(anchors(store)[1].p).toEqual({ x: 400, y: 300 })
  })

  it('shapes edit the same way', () => {
    const store = setup()
    click(500, 750) // the square's top line (not on a point)
    expect(store.getState().selectedPathId).toBe('sq')
    drag([450, 750], [430, 700])
    expect(anchors(store, 'sq')[0].p).toEqual({ x: 430, y: 700 })
  })

  it('a hidden path shows no points and no box', () => {
    const store = setup()
    act(() => store.getState().toggleHidden('c'))
    expect(screen.queryAllByTestId(/^point-/)).toHaveLength(0)
    expect(screen.queryByTestId('move-box')).toBeNull()
  })

  it('with "Show line" off the points still show while the path is selected', () => {
    const store = setup()
    act(() => store.getState().edit((s) => ({ ...s, paths: s.paths.map((p) => (p.id === 'c' ? { ...p, showLine: false } : p)) })))
    expect(screen.getAllByTestId(/^point-/)).toHaveLength(3)
  })
})
