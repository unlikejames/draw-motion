// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../render/testCtx'
import type { Scene } from '../render/scene'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import type { EditorStoreApi } from '../store/editorStore'
import { PAUSE_HINT, PAUSE_HINT_GAP } from './canvas/MoveLayer'
import { PreviewCanvas } from './canvas/PreviewCanvas'
import { pathFromCurve } from './draw/newPath'
import editorCss from './editor.css?raw'
import { PAUSE_MODE_LABEL } from './panels/PathCard'
import { RightPanel } from './panels/RightPanel'
import { runKeyAction } from './useKeyboard'
import { UI_SCALE } from './uiScale'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// a straight line from 100,500 to 900,500 with one object
const line = pathFromCurve('c', [{ p: { x: 100, y: 500 }, smooth: false }, { p: { x: 900, y: 500 }, smooth: false }], false)
const base: Scene = { width: 1000, height: 1000, background: '#fff', paths: [line], objects: [{ id: 'o', pathId: 'c', kind: 'shape', shape: 'circle', size: 40, fill: '#000' }] }
const VIEW = { scale: 0.5, x: 100, y: 50 }
const at = (x: number, y: number) => ({ clientX: VIEW.x + x * VIEW.scale, clientY: VIEW.y + y * VIEW.scale })

function setup(): EditorStoreApi {
  const store = createEditorStore(base)
  store.getState().setView(VIEW)
  render(
    <EditorStoreProvider store={store}>
      <PreviewCanvas loadImages={() => Promise.resolve()} />
      <RightPanel />
    </EditorStoreProvider>,
  )
  return store
}
const button = () => screen.getByRole('button', { name: /^(Add a pause|Pick a spot on the path)$/ })
const layer = () => screen.getByTestId('draw-surface')

describe('"Add a pause" in the Path panel (Figma 278:6218, 278:8060)', () => {
  it('sits under Speed as a full-width button with the pause icon; there is no sub-tool bar', () => {
    setup()
    expect(button().textContent).toBe('Add a pause')
    expect(button().querySelector('img')).not.toBeNull()
    expect(screen.queryByRole('toolbar', { name: 'Path tools' })).toBeNull()
    const speed = screen.getByRole('slider', { name: 'Speed' })
    expect(speed.compareDocumentPosition(button()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Apple look 400:19673: a 40 px .dm-pill with the 22 px icon, full width, #404040, Semi Bold 14
    expect(editorCss).toMatch(/\.dm-add-pause\s*{[^}]*--h:\s*40px;[^}]*--icon:\s*22px;[^}]*width:\s*100%;[^}]*background:\s*var\(--dm-control\);[^}]*font:\s*600 14px\/17px/)
    expect(button().classList.contains('dm-pill')).toBe(true)
  })

  it('a click turns pause mode on: brand purple, "Pick a spot on the path"; clicking again cancels', () => {
    const store = setup()
    fireEvent.click(button())
    expect(store.getState().subTool).toBe('pausePoint')
    expect(button().textContent).toBe(PAUSE_MODE_LABEL)
    expect(button().getAttribute('aria-pressed')).toBe('true')
    expect(button().className).toContain('dm-add-pause--on')
    expect(editorCss).toMatch(/\.dm-add-pause--on,\s*\.dm-add-pause--on:hover\s*{\s*background:\s*#6b3fd8/)
    fireEvent.click(button())
    expect(store.getState().subTool).toBeNull()
    expect(button().textContent).toBe('Add a pause')
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('in pause mode a faded marker follows the pointer along the path, with the hint above it', () => {
    setup()
    fireEvent.click(button())
    fireEvent.pointerMove(layer(), { pointerId: 1, ...at(300, 506) })
    const ghost = screen.getByTestId('pause-ghost')
    expect(parseFloat(ghost.style.left)).toBeCloseTo(VIEW.x + 300 * VIEW.scale - 15, 2) // on the path, not under the pointer
    expect(parseFloat(ghost.style.top)).toBeCloseTo(VIEW.y + 500 * VIEW.scale - 15, 2)
    expect(screen.getByText(PAUSE_HINT).textContent).toBe('Click where the objects should stop for a moment · Esc to cancel')
    expect(parseFloat((screen.getByText(PAUSE_HINT) as HTMLElement).style.top)).toBeCloseTo((VIEW.y + 500 * VIEW.scale - PAUSE_HINT_GAP * UI_SCALE) / UI_SCALE, 2)
    expect(editorCss).toMatch(/\.dm-pause-ghost\s*{[^}]*opacity:\s*0\.55/)
    fireEvent.pointerMove(layer(), { pointerId: 1, ...at(300, 800) }) // away from the path: no ghost
    expect(screen.queryByTestId('pause-ghost')).toBeNull()
  })

  it('clicking the path adds the pause there, opens its popover and turns pause mode off; one undo step', () => {
    const store = setup()
    fireEvent.click(button())
    fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, ...at(300, 502) })
    fireEvent.pointerUp(layer(), { pointerId: 1, ...at(300, 502) })
    expect(store.getState().document.paths[0].pauses.map((p) => Math.round(p.at * 100) / 100)).toEqual([0.25])
    expect(store.getState().selectedPause).toEqual({ pathId: 'c', index: 0 })
    expect(screen.getByRole('dialog', { name: 'Pause point' })).toBeTruthy()
    expect(store.getState().subTool).toBeNull()
    expect(button().textContent).toBe('Add a pause')
    expect(screen.queryByTestId('pause-ghost')).toBeNull()
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('Escape cancels pause mode', () => {
    const store = setup()
    fireEvent.click(button())
    act(() => void runKeyAction('escape', store))
    expect(store.getState().subTool).toBeNull()
    expect(store.getState().selectedPathId).toBe('c')
  })

  it('a hidden path cannot get a pause', () => {
    const store = setup()
    act(() => store.getState().toggleHidden('c'))
    expect((button() as HTMLButtonElement).disabled).toBe(true)
  })
})
