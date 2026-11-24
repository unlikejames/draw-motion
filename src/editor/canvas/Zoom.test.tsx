// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../../render/testCtx'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { Editor } from '../Editor'
import { makeSampleScene } from '../sampleScene'
import { MARKER_HIT_RADIUS } from './PauseMarkers'
import { MAX_SCALE, MIN_SCALE, ZOOM_STEP, screenToScene } from './view'
import { FALLBACK_REGION, fitEditorView } from './PreviewCanvas'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function setup() {
  const store = createEditorStore(makeSampleScene())
  const view = render(
    <EditorStoreProvider store={store}>
      <Editor loadImages={() => Promise.resolve()} />
    </EditorStoreProvider>,
  )
  const workspace = view.container.querySelector('.dm-workspace') as HTMLElement
  const grid = view.container.querySelector('.dm-grid') as HTMLElement
  return { store, view, workspace, grid }
}

const FIT = fitEditorView({ width: 1920, height: 1080 }, FALLBACK_REGION)
const current = (store: ReturnType<typeof createEditorStore>) => store.getState().view ?? FIT

describe('zoom', () => {
  it('starts at fit: no stored view, Figma\'s size times the UI scale (31%) on the readout', () => {
    const { store } = setup()
    expect(store.getState().view).toBeNull()
    expect(screen.getByLabelText('Zoom level').textContent).toBe('31%')
    expect((screen.getByRole('button', { name: /Fit the scene/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('Cmd + wheel zooms in around the pointer, and the spot under the pointer stays under it', () => {
    const { store, workspace } = setup()
    const before = screenToScene(FIT, { x: 600, y: 400 })
    fireEvent.wheel(workspace, { metaKey: true, deltaY: -100, clientX: 600, clientY: 400 })
    const v = current(store)
    expect(v.scale).toBeGreaterThan(FIT.scale)
    const after = screenToScene(v, { x: 600, y: 400 })
    expect(Math.abs(after.x - before.x)).toBeLessThan(1e-6)
    expect(Math.abs(after.y - before.y)).toBeLessThan(1e-6)
  })

  it('Ctrl + wheel (a trackpad pinch) zooms out', () => {
    const { store, workspace } = setup()
    fireEvent.wheel(workspace, { ctrlKey: true, deltaY: 100, clientX: 700, clientY: 500 })
    expect(current(store).scale).toBeLessThan(FIT.scale)
  })

  it('Cmd + plus and minus step the zoom around the centre of the workspace; Cmd + 0 goes back to fit', () => {
    const { store } = setup()
    fireEvent.keyDown(window, { key: '=', metaKey: true })
    expect(current(store).scale).toBeCloseTo(FIT.scale * ZOOM_STEP, 10)
    fireEvent.keyDown(window, { key: '+', ctrlKey: true })
    expect(current(store).scale).toBeCloseTo(FIT.scale * ZOOM_STEP * ZOOM_STEP, 10)
    fireEvent.keyDown(window, { key: '-', metaKey: true })
    expect(current(store).scale).toBeCloseTo(FIT.scale * ZOOM_STEP, 10)
    fireEvent.keyDown(window, { key: '0', metaKey: true })
    expect(store.getState().view).toBeNull()
  })

  it('stays between 10% and 800%', () => {
    const { store, workspace } = setup()
    for (let k = 0; k < 60; k++) fireEvent.wheel(workspace, { metaKey: true, deltaY: -100, clientX: 700, clientY: 400 })
    expect(current(store).scale).toBe(MAX_SCALE)
    expect(screen.getByLabelText('Zoom level').textContent).toBe('800%')
    for (let k = 0; k < 120; k++) fireEvent.wheel(workspace, { metaKey: true, deltaY: 100, clientX: 700, clientY: 400 })
    expect(current(store).scale).toBe(MIN_SCALE)
    expect(screen.getByLabelText('Zoom level').textContent).toBe('10%')
  })

  it('the zoom keys are left alone while the user types', () => {
    const { store, view } = setup()
    const input = document.createElement('input')
    input.type = 'text'
    view.container.appendChild(input)
    input.focus()
    fireEvent.keyDown(input, { key: '=', metaKey: true })
    expect(store.getState().view).toBeNull()
  })

  it('the Fit button shows the zoom level, is on only when zoomed, and returns to fit', () => {
    const { store, workspace } = setup()
    fireEvent.wheel(workspace, { metaKey: true, deltaY: -100, clientX: 700, clientY: 400 })
    const fit = screen.getByRole('button', { name: /Fit the scene/ }) as HTMLButtonElement
    expect(fit.disabled).toBe(false)
    fireEvent.click(fit)
    expect(store.getState().view).toBeNull()
    expect(screen.getByLabelText('Zoom level').textContent).toBe('31%')
  })

  it('zoom and pan are view state: no undo step, and the document is untouched', () => {
    const { store, workspace } = setup()
    const doc = store.getState().document
    fireEvent.wheel(workspace, { metaKey: true, deltaY: -100, clientX: 700, clientY: 400 })
    fireEvent.wheel(workspace, { deltaX: 10, deltaY: 20 })
    expect(store.getState().document).toBe(doc)
    expect(store.getState().undoStack).toHaveLength(0)
  })
})

describe('pan', () => {
  it('a plain scroll moves the workspace the opposite way and keeps the zoom', () => {
    const { store, workspace } = setup()
    fireEvent.wheel(workspace, { deltaX: 10, deltaY: 50 })
    const v = current(store)
    expect(v.scale).toBeCloseTo(FIT.scale, 10)
    expect(v.x).toBeCloseTo(FIT.x - 10, 6)
    expect(v.y).toBeCloseTo(FIT.y - 50, 6)
  })

  it('holding Space shows the hand, and a drag then moves the workspace; a drag does not play or pause', () => {
    const { store, workspace } = setup()
    const playing = store.getState().playing
    fireEvent.keyDown(window, { key: ' ' })
    expect(workspace.className).toContain('dm-workspace--hand')
    fireEvent.mouseDown(workspace, { button: 0, clientX: 500, clientY: 400 })
    fireEvent.mouseMove(window, { clientX: 540, clientY: 380 })
    fireEvent.mouseMove(window, { clientX: 560, clientY: 390 })
    fireEvent.mouseUp(window)
    fireEvent.keyUp(window, { key: ' ' })
    const v = current(store)
    expect(v.x).toBeCloseTo(FIT.x + 60, 6)
    expect(v.y).toBeCloseTo(FIT.y - 10, 6)
    expect(store.getState().playing).toBe(playing)
    expect(workspace.className).not.toContain('dm-workspace--hand')
  })

  it('without Space, a drag on the workspace does not pan; a tap on Space plays or pauses', () => {
    const { store, workspace } = setup()
    fireEvent.mouseDown(workspace, { button: 0, clientX: 500, clientY: 400 })
    fireEvent.mouseMove(window, { clientX: 600, clientY: 400 })
    fireEvent.mouseUp(window)
    expect(store.getState().view).toBeNull()
    fireEvent.keyDown(window, { key: ' ' })
    fireEvent.keyUp(window, { key: ' ' })
    expect(store.getState().playing).toBe(false)
  })
})

describe('what stays the same size', () => {
  it('panels and bars are untouched by zoom and pan', () => {
    const { view, workspace } = setup()
    const parts = ['.dm-left', '.dm-right', '.dm-topbar', '.dm-bottombar']
    const html = () => parts.map((p) => (view.container.querySelector(p) as HTMLElement).outerHTML)
    const before = html()
    fireEvent.wheel(workspace, { metaKey: true, deltaY: -100, clientX: 700, clientY: 400 })
    fireEvent.wheel(workspace, { deltaX: 30, deltaY: 30 })
    expect(html()).toEqual(before)
    for (const p of parts) expect((view.container.querySelector(p) as HTMLElement).style.transform).toBe('')
  })

  it('pause marker click targets keep their size at 10% and at 800%', () => {
    const { workspace, view } = setup()
    const radii = () => Array.from(view.container.querySelectorAll('.dm-marker__hit')).map((c) => c.getAttribute('r'))
    expect(radii()).toEqual([String(MARKER_HIT_RADIUS)])
    for (let k = 0; k < 60; k++) fireEvent.wheel(workspace, { metaKey: true, deltaY: -100, clientX: 700, clientY: 400 })
    expect(radii()).toEqual([String(MARKER_HIT_RADIUS)])
    for (let k = 0; k < 160; k++) fireEvent.wheel(workspace, { metaKey: true, deltaY: 100, clientX: 700, clientY: 400 })
    expect(radii()).toEqual([String(MARKER_HIT_RADIUS)])
    expect(MARKER_HIT_RADIUS * 2).toBeGreaterThanOrEqual(44)
  })

  it('the dots stay 2px: the grid only changes its spacing and position, never the dot', () => {
    const { workspace, grid } = setup()
    expect(grid.style.getPropertyValue('--dm-grid-z')).toBe('1')
    expect(grid.style.getPropertyValue('--dm-grid-px')).toBe('0px')
    fireEvent.wheel(workspace, { metaKey: true, deltaY: -100, clientX: 700, clientY: 400 })
    expect(Number(grid.style.getPropertyValue('--dm-grid-z'))).toBeGreaterThan(1)
    expect(grid.style.getPropertyValue('--dm-grid-px')).not.toBe('0px')
    // the dot radius is a fixed 1px in the stylesheet, whatever the zoom
    fireEvent.keyDown(window, { key: '0', metaKey: true })
    expect(grid.style.getPropertyValue('--dm-grid-z')).toBe('1')
    expect(grid.style.getPropertyValue('--dm-grid-px')).toBe('0px')
  })

  it('the view is never part of the export: it is not in the document or the history', () => {
    const { store, workspace } = setup()
    fireEvent.wheel(workspace, { metaKey: true, deltaY: -100, clientX: 700, clientY: 400 })
    expect(JSON.stringify(store.getState().document)).not.toContain('scale')
    expect(store.getState().undoStack).toHaveLength(0)
    act(() => store.getState().setView(null))
  })
})
