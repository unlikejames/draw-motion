// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../render/testCtx'
import type { Scene } from '../render/scene'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import type { EditorStoreApi } from '../store/editorStore'
import { makePath } from '../engine/testHelpers'
import { addPause, pauseIndexFor } from '../store/documentEdits'
import { PreviewCanvas } from './canvas/PreviewCanvas'
import { pathFromCurve } from './draw/newPath'
import { nearestOnPolyline } from './draw/bezier'
import { SubToolBar } from './SubToolBar'
import { NEEDS_POINTS_TIP, SUB_TOOLS } from './tools/subTools'
import editorCss from './editor.css?raw'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// a straight editable line from 100,500 to 900,500 with one pause at 0.75, and a plain path
const line = { ...pathFromCurve('c', [{ p: { x: 100, y: 500 }, smooth: false }, { p: { x: 900, y: 500 }, smooth: false }], false), pauses: [{ at: 0.75, seconds: 2 }] }
const plain = makePath({ id: 'plain', points: [{ x: 100, y: 900 }, { x: 900, y: 900 }] })
const base: Scene = { width: 1000, height: 1000, background: '#fff', paths: [line, plain], objects: [{ id: 'o', pathId: 'c', kind: 'shape', shape: 'circle', size: 40, fill: '#000' }] }
const VIEW = { scale: 0.5, x: 100, y: 50 }
const at = (x: number, y: number) => ({ clientX: VIEW.x + x * VIEW.scale, clientY: VIEW.y + y * VIEW.scale })

function setup(scene: Scene = base): EditorStoreApi {
  const store = createEditorStore(scene)
  store.getState().setView(VIEW)
  render(
    <EditorStoreProvider store={store}>
      <PreviewCanvas loadImages={() => Promise.resolve()} />
      <SubToolBar />
    </EditorStoreProvider>,
  )
  return store
}
const layer = () => screen.getByTestId('draw-surface')
const click = (x: number, y: number) => {
  fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, ...at(x, y) })
  fireEvent.pointerUp(layer(), { pointerId: 1, ...at(x, y) })
}
const button = (name: string) => screen.getByRole('button', { name })
const anchors = (store: EditorStoreApi) => store.getState().document.paths[0].source?.anchors ?? []

describe('sub-tool bar (Figma 11)', () => {
  it('shows Add point, Remove point and Pause point with their Figma icons while a path is selected', () => {
    setup()
    expect(screen.getByRole('toolbar', { name: 'Path tools' })).toBeTruthy()
    expect(screen.getAllByRole('button', { pressed: false }).map((b) => b.textContent)).toEqual(expect.arrayContaining(['Add point', 'Remove point', 'Pause point']))
    expect(new Set(SUB_TOOLS.map((t) => t.icon)).size).toBe(3)
    for (const img of screen.getByRole('toolbar').querySelectorAll('img')) expect(img.getAttribute('src')).toBeTruthy()
  })

  it('there is no bar with no path selected, with a hidden path, or while drawing', () => {
    const store = setup()
    act(() => store.getState().selectPath(null))
    expect(screen.queryByRole('toolbar')).toBeNull()
    act(() => {
      store.getState().selectPath('c')
      store.getState().toggleHidden('c')
    })
    expect(screen.queryByRole('toolbar')).toBeNull()
    act(() => {
      store.getState().toggleHidden('c')
      store.getState().setTool('freehand')
    })
    expect(screen.queryByRole('toolbar')).toBeNull()
  })

  it('the one that is on is orange with its tooltip above it; pressing it again turns it off', () => {
    const store = setup()
    fireEvent.click(button('Pause point'))
    expect(store.getState().subTool).toBe('pausePoint')
    expect(button('Pause point').className).toContain('dm-subtool--on')
    expect(screen.getByRole('tooltip').textContent).toBe('Click a point on the path to pause there')
    expect(screen.getByRole('tooltip').textContent).not.toMatch(/\bP\b/) // no key badge
    expect(editorCss).toMatch(/\.dm-subtool--on,\s*\.dm-subtool--on:hover\s*{[^}]*background:\s*#f97316/)
    fireEvent.click(button('Pause point'))
    expect(store.getState().subTool).toBeNull()
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('Add point and Remove point are off for a path with no editable points; Pause point still works', () => {
    const store = setup()
    act(() => store.getState().selectPath('plain'))
    expect(button('Add point').getAttribute('aria-disabled')).toBe('true')
    expect(button('Add point').getAttribute('title')).toBe(NEEDS_POINTS_TIP)
    fireEvent.click(button('Add point'))
    expect(store.getState().subTool).toBeNull()
    fireEvent.click(button('Pause point'))
    click(300, 900)
    expect(store.getState().document.paths[1].pauses).toHaveLength(1)
  })

  it('Add point: a ghost point follows the line, and a click adds a point there without changing the shape', () => {
    const store = setup()
    fireEvent.click(button('Add point'))
    fireEvent.pointerMove(layer(), { pointerId: 1, ...at(300, 503) })
    expect(screen.getByTestId('add-point-ghost')).toBeTruthy()
    fireEvent.pointerMove(layer(), { pointerId: 1, ...at(300, 700) })
    expect(screen.queryByTestId('add-point-ghost')).toBeNull()
    const before = store.getState().document.paths[0].points
    click(300, 503)
    const pts = anchors(store).map((a) => a.p)
    expect(pts).toHaveLength(3)
    expect(pts[1].x).toBeCloseTo(300, 3)
    expect(pts[1].y).toBeCloseTo(500, 9)
    for (const p of before) expect(nearestOnPolyline(store.getState().document.paths[0].points, p)?.distance).toBeLessThan(1e-9)
    expect(store.getState().undoStack).toHaveLength(1)
    click(300, 800) // away from the line: nothing
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('Remove point: a click on a point removes it, never below the minimum', () => {
    const store = setup()
    fireEvent.click(button('Add point'))
    click(500, 500)
    fireEvent.click(button('Remove point'))
    click(500, 500)
    expect(anchors(store)).toHaveLength(2)
    click(100, 500)
    expect(anchors(store)).toHaveLength(2)
    expect(store.getState().undoStack).toHaveLength(2)
  })

  it('Pause point: a click on the path adds a 1 s pause there, kept in order, selected so the Pause card shows', () => {
    const store = setup()
    fireEvent.click(button('Pause point'))
    expect(screen.queryByRole('note')).toBeNull() // no hint bar (James hid it on Figma 11); the tooltip says what to do
    expect(screen.getByRole('tooltip').textContent).toBe('Click a point on the path to pause there')
    click(300, 500)
    const pauses = store.getState().document.paths[0].pauses
    expect(pauses.map((p) => [Math.round(p.at * 1000) / 1000, p.seconds])).toEqual([
      [0.25, 1],
      [0.75, 2],
    ])
    expect(store.getState().selectedPause).toEqual({ pathId: 'c', index: 0 })
    expect(store.getState().undoStack).toHaveLength(1)
    // the click that ends on the new marker (it appears under the pointer) must not clear it again (found in the browser)
    fireEvent.click(document.querySelector('.dm-workspace') as Element)
    expect(store.getState().selectedPause).toEqual({ pathId: 'c', index: 0 })
  })

  it('while a sub-tool is on, dragging a point, a handle or the box does nothing', () => {
    const store = setup()
    fireEvent.click(button('Pause point'))
    fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, ...at(900, 500) })
    fireEvent.pointerMove(layer(), { pointerId: 1, ...at(700, 300) })
    fireEvent.pointerUp(layer(), { pointerId: 1, ...at(700, 300) })
    expect(anchors(store)[1].p).toEqual({ x: 900, y: 500 })
  })

  it('choosing another path or the other tool turns the sub-tool off', () => {
    const store = setup()
    fireEvent.click(button('Pause point'))
    click(500, 900) // the plain path's line
    expect(store.getState().selectedPathId).toBe('plain')
    expect(store.getState().subTool).toBeNull()
  })

  it('a fourth sub-tool in the list shows up with no change to the bar', () => {
    const store = createEditorStore(base)
    render(
      <EditorStoreProvider store={store}>
        <SubToolBar list={[...SUB_TOOLS, { id: 'smoothAll', label: 'Smooth all', icon: SUB_TOOLS[0].icon, tooltip: 'Make every point smooth', needsPoints: true }]} />
      </EditorStoreProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Smooth all' }))
    expect(store.getState().subTool).toBe('smoothAll')
  })

  it('has a 44px click area on screen', () => {
    // 42px high button (24 + 9 + 9) with 1px more on each side; the extra room keeps it 44 inside the scaled chrome
    expect(editorCss).toMatch(/\.dm-subtool::after\s*{[^}]*inset:\s*calc\(-1px - var\(--dm-hit-extra\)\)/)
  })
})

describe('addPause', () => {
  it('keeps pauses in order, does not double one, and clamps', () => {
    const s = addPause('c', 0.5, 1)(base)
    expect(s.paths[0].pauses.map((p) => p.at)).toEqual([0.5, 0.75])
    expect(addPause('c', 0.5005)(s)).toBe(s)
    expect(addPause('c', 2)(base).paths[0].pauses.map((p) => p.at)).toEqual([0.75, 1])
    expect(addPause('c', NaN)(base)).toBe(base)
    expect(pauseIndexFor([{ at: 0.2 }, { at: 0.6 }], 0.4)).toBe(1)
  })
})
