// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../../render/testCtx'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { makeSampleScene } from '../sampleScene'
import { PreviewCanvas } from './PreviewCanvas'

const noImages = () => Promise.resolve()

function setup() {
  const store = createEditorStore(makeSampleScene())
  render(
    <EditorStoreProvider store={store}>
      <PreviewCanvas loadImages={noImages} />
    </EditorStoreProvider>,
  )
  return store
}

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const marker = () => screen.queryByRole('button', { name: /Pause point 1 of 1 on Path 1/ })

describe('PreviewCanvas', () => {
  it('shows the scene label and the canvas, and no Feel badge (the Feel card shows the feel)', () => {
    const store = setup()
    expect(screen.getByText('Scene 1')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Your scene' })).toBeTruthy()
    expect(screen.queryByText(/^Feel:/)).toBeNull()
    act(() => store.getState().selectPath('sample-wave'))
    expect(screen.queryByText(/^Feel:/)).toBeNull()
  })

  it('shows one marker per pause point of a visible path, and none for a hidden path', () => {
    const store = setup()
    expect(marker()).not.toBeNull()
    act(() => store.getState().toggleHidden('dev-path'))
    expect(marker()).toBeNull()
    act(() => store.getState().toggleHidden('dev-path'))
    expect(marker()).not.toBeNull()
  })

  it('clicking a marker selects that pause point; clicking it again keeps it (James, 2026-11-25)', () => {
    const store = setup()
    // pause points show only on the selected path (James, 2 Dec): another path selected, none of this one's
    act(() => store.getState().selectPath('sample-wave'))
    expect(marker()).toBeNull()
    act(() => store.getState().selectPath(null))
    expect(marker()).toBeNull()
    act(() => store.getState().selectPath('dev-path'))
    fireEvent.click(marker() as Element)
    expect(store.getState().selectedPause).toEqual({ pathId: 'dev-path', index: 0 })
    expect(store.getState().selectedPathId).toBe('dev-path')
    fireEvent.click(marker() as Element)
    fireEvent.click(document.querySelector('.dm-marker__body') as Element)
    expect(store.getState().document.paths[0]?.pauses).toHaveLength(1)
    expect(store.getState().selectedPause).toEqual({ pathId: 'dev-path', index: 0 })
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('the marker\'s x badge removes that pause point, as one undo step', () => {
    const store = setup()
    fireEvent.click(marker() as Element)
    const x = screen.getByRole('button', { name: 'Remove pause point 1 of 1 on Path 1' })
    fireEvent.click(x)
    expect(store.getState().document.paths[0]?.pauses).toHaveLength(0)
    expect(store.getState().selectedPause).toBeNull()
    expect(store.getState().undoStack).toHaveLength(1)
    act(() => store.getState().undo())
    expect(store.getState().document.paths[0]?.pauses).toHaveLength(1)
  })

  it('pressing Enter on the x removes it too', () => {
    const store = setup()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Remove pause point 1 of 1 on Path 1' }), { key: 'Enter' })
    expect(store.getState().document.paths[0]?.pauses).toHaveLength(0)
  })

  it('pressing Enter on a marker selects it', () => {
    const store = setup()
    fireEvent.keyDown(marker() as Element, { key: 'Enter' })
    expect(store.getState().selectedPause).toEqual({ pathId: 'dev-path', index: 0 })
  })

  it('clicking the empty workspace clears the pause point and unselects the path (Spec 3)', () => {
    const store = setup()
    fireEvent.click(marker() as Element)
    // the press lands on the drawing surface, at the workspace corner, outside every path
    fireEvent.pointerDown(screen.getByTestId('draw-surface'), { button: 0, pointerId: 1, clientX: 2, clientY: 2 })
    expect(store.getState().selectedPause).toBeNull()
    expect(store.getState().selectedPathId).toBeNull()
  })

  it('the marker that is selected says so', () => {
    const store = setup()
    expect(marker()?.getAttribute('aria-pressed')).toBe('false')
    act(() => store.getState().selectPause({ pathId: 'dev-path', index: 0 }))
    expect(marker()?.getAttribute('aria-pressed')).toBe('true')
  })

  it('draws without a picture loaded and does not throw', () => {
    expect(() => setup()).not.toThrow()
  })
})
