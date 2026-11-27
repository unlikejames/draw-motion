// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../../render/testCtx'
import type { Scene } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import type { EditorStoreApi } from '../../store/editorStore'
import { pathFromCurve } from '../draw/newPath'
import { squareCurve } from '../draw/testShapes'
import { keyAction } from '../useKeyboard'
import { PreviewCanvas } from './PreviewCanvas'
import { BOX_RADIUS, CORNER_PX, CORNER_RADIUS } from './MoveLayer'
import editorCss from '../editor.css?raw'

// James, 2026-11-25: paths have no editable points. Selecting one shows only its box (move, resize, rotate).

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
const square = pathFromCurve('sq', squareCurve({ x: 500, y: 800 }, 100).anchors, true)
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

describe('no editable points (James, 2026-11-25)', () => {
  it('a selected path shows its box and resize corner, but no points and no handles', () => {
    const store = setup()
    expect(store.getState().selectedPathId).toBe('c')
    expect(screen.getByTestId('move-box')).toBeTruthy()
    expect(screen.getByTestId('resize-handle')).toBeTruthy()
    expect(screen.queryAllByTestId(/^point-/)).toHaveLength(0)
    expect(screen.queryAllByTestId(/^handle-/)).toHaveLength(0)
    expect(screen.queryByTestId('add-point-ghost')).toBeNull()
    // the box (James, 2026-11-27): square corners; four 6 x 6 black square handles centred on its corners
    const box = screen.getByTestId('move-box')
    expect(box.getAttribute('rx')).toBe(String(BOX_RADIUS))
    const corners = screen.getByTestId('move-box-frame').querySelectorAll('.dm-box__corner')
    expect(corners).toHaveLength(4)
    const x = Number(box.getAttribute('x'))
    const y = Number(box.getAttribute('y'))
    const w = Number(box.getAttribute('width'))
    const h = Number(box.getAttribute('height'))
    const centres = Array.from(corners).map((c) => [Number(c.getAttribute('x')) + CORNER_PX / 2, Number(c.getAttribute('y')) + CORNER_PX / 2])
    expect(centres).toEqual([
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ])
    for (const c of corners) {
      expect(c.getAttribute('width')).toBe('6') // 6 x 6 (James, 2026-11-27; was 7 x 7, then 3 x 3)
      expect(c.getAttribute('height')).toBe('6')
      expect(c.getAttribute('rx')).toBe(String(CORNER_RADIUS))
    }
    expect(BOX_RADIUS).toBe(0) // square corners (Figma 03, 2026-11-25)
    expect(CORNER_RADIUS).toBe(0)
    // a 1 px black line (was 1.5); the handles are plain black squares with no line round them, so they stay 3 px
    expect(editorCss).toMatch(/\.dm-box\s*{[^}]*fill:\s*none;[^}]*stroke:\s*#000000;[^}]*stroke-width:\s*1px/)
    expect(editorCss).not.toMatch(/\.dm-box\s*{[^}]*dasharray/)
    expect(editorCss).toMatch(/\.dm-box__corner\s*{\s*fill:\s*#000000;\s*}/)
    click(400, 300)
    expect(screen.queryAllByTestId(/^handle-/)).toHaveLength(0)
  })

  it('dragging where a point is moves the whole path, in one undo step; pause fractions stay', () => {
    const store = setup()
    drag([400, 300], [420, 250])
    expect(anchors(store).map((a) => a.p)).toEqual([
      { x: 120, y: 450 },
      { x: 420, y: 250 },
      { x: 720, y: 450 },
    ])
    expect(anchors(store)[1].out).toEqual({ x: 100, y: 0 })
    expect(store.getState().document.paths[0].pauses).toEqual(withPause.pauses)
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('Alt-click no longer switches a point between corner and smooth', () => {
    const store = setup()
    click(100, 500, true)
    expect(anchors(store)[0].smooth).toBe(false)
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('Delete and Backspace remove the selection, not a point (James, 2026-11-25; see MultiSelect.test.tsx)', () => {
    const target = { tagName: 'BODY' }
    for (const key of ['Delete', 'Backspace']) expect(keyAction({ key, metaKey: false, ctrlKey: false, shiftKey: false, target })).toBe('delete')
  })

  it('shapes move as a whole too', () => {
    const store = setup()
    click(500, 750) // the square's top line
    expect(store.getState().selectedPathId).toBe('sq')
    const before = anchors(store, 'sq').map((a) => a.p)
    drag([500, 750], [480, 700]) // on the line, away from the corner handle that now sits on the square's corner
    expect(anchors(store, 'sq').map((a) => a.p)).toEqual(before.map((p) => ({ x: p.x - 20, y: p.y - 50 })))
  })

  it('a hidden path shows no box', () => {
    const store = setup()
    act(() => store.getState().toggleHidden('c'))
    expect(screen.queryByTestId('move-box')).toBeNull()
  })
})
