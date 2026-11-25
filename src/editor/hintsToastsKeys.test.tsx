// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../render/testCtx'
import type { Scene } from '../render/scene'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { pathFromCurve } from './draw/newPath'
import { squareCurve } from './draw/testShapes'
import { Editor } from './Editor'
import { makeSampleScene } from './sampleScene'
import { TOAST_MS, TOAST_OUTSIDE } from './Toasts'
import { keyAction, runKeyAction } from './useKeyboard'
import { bannedWordsIn } from './words'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const square = pathFromCurve('sq', squareCurve({ x: 540, y: 960 }, 400).anchors, true)
function sceneWithSquare(): Scene {
  const base = makeSampleScene()
  return { ...base, paths: [square, ...base.paths] }
}

function renderEditor(scene = sceneWithSquare()) {
  const store = createEditorStore(scene)
  render(
    <EditorStoreProvider store={store}>
      <Editor loadImages={() => Promise.resolve()} />
    </EditorStoreProvider>,
  )
  return store
}

const press = (key: string) => ({ key, metaKey: false, ctrlKey: false, shiftKey: false, target: { tagName: 'BODY' } })

describe('no Pen tool', () => {
  it('the editor has no Pen anywhere', () => {
    renderEditor()
    expect(screen.queryByRole('radio', { name: 'Pen' })).toBeNull()
    expect(document.body.textContent ?? '').not.toMatch(/\bPen\b/)
  })
})

describe('no hint bars (James, 2026-11-24: hidden on Figma 07 and 11)', () => {
  it('shows no hint bar under the scene, no sub-tool bar and no old tooltip; "Add a pause" is in the Path panel', () => {
    renderEditor()
    expect(screen.queryByRole('note')).toBeNull()
    expect(screen.queryByRole('toolbar', { name: 'Path tools' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Add a pause' }))
    expect(screen.queryByRole('note')).toBeNull()
    expect(document.body.textContent ?? '').not.toContain('Click a point on the path to pause there')
    expect(bannedWordsIn(document.body.textContent ?? '')).toEqual([])
  })
})

describe('toasts', () => {
  it('shows one toast at a time, closes with the x, and goes away by itself after about 3 seconds', () => {
    vi.useFakeTimers()
    const store = renderEditor()
    act(() => void store.getState().showToast('hint', 'first'))
    act(() => void store.getState().showToast('error', TOAST_OUTSIDE))
    const status = screen.getByRole('status', { name: 'Messages' })
    expect(status.textContent).toContain(TOAST_OUTSIDE)
    expect(status.textContent).not.toContain('first')
    expect(status.querySelector('.dm-toast--error')).toBeTruthy()
    act(() => void vi.advanceTimersByTime(TOAST_MS - 10))
    expect(status.textContent).toContain(TOAST_OUTSIDE)
    act(() => void vi.advanceTimersByTime(20))
    expect(status.textContent).toBe('')
    act(() => void store.getState().showToast('hint', 'again'))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.getByRole('status', { name: 'Messages' }).textContent).toBe('')
  })
})

describe('keys', () => {
  it('V picks Move and P picks "Draw a path" (James, 2026-11-25); no other letter picks a tool', () => {
    expect(keyAction(press('v'))).toBe('toolMove')
    expect(keyAction(press('V'))).toBe('toolMove')
    expect(keyAction(press('p'))).toBe('toolDraw')
    for (const key of ['f', 'm', 'd']) expect(keyAction(press(key))).toBeNull()
    expect(keyAction({ ...press('p'), metaKey: true })).toBeNull() // Cmd+P stays the browser's
    expect(keyAction({ ...press('v'), target: { tagName: 'INPUT', type: 'text' } })).toBeNull() // typing a v
    const store = createEditorStore(sceneWithSquare())
    runKeyAction('toolDraw', store)
    expect(store.getState().tool).toBe('freehand')
    runKeyAction('toolMove', store)
    expect(store.getState().tool).toBe('move')
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('Escape steps back one thing at a time: the line being drawn, the sub-tool, the toast, the selected path', () => {
    const store = createEditorStore(sceneWithSquare())
    const s = () => store.getState()
    s().showToast('hint', 'hi')
    s().setSubTool('pausePoint')
    s().setDraft({ points: [{ x: 1, y: 1 }], straight: false })
    runKeyAction('escape', store)
    expect(s().draft).toBeNull()
    expect(s().subTool).toBe('pausePoint')
    runKeyAction('escape', store)
    expect(s().subTool).toBeNull()
    expect(s().toast).not.toBeNull()
    runKeyAction('escape', store)
    expect(s().toast).toBeNull()
    expect(s().selectedPathId).toBe('sq')
    runKeyAction('escape', store) // then the path is unselected
    expect(s().selectedPathId).toBeNull()
    expect(runKeyAction('escape', store)).toBe(false)
    expect(s().undoStack).toHaveLength(0)
  })

  it('Delete and Backspace remove what is selected (James, 2026-11-25: replaces "do nothing")', () => {
    expect(keyAction(press('Delete'))).toBe('delete')
    expect(keyAction(press('Backspace'))).toBe('delete')
    expect(keyAction({ ...press('Backspace'), metaKey: true })).toBeNull()
  })

  it('keys are left alone while typing', () => {
    expect(keyAction({ ...press('Delete'), target: { tagName: 'INPUT', type: 'text' } })).toBeNull()
    expect(keyAction({ ...press('Escape'), target: { tagName: 'TEXTAREA' } })).toBeNull()
  })
})
