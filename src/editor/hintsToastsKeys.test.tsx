// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../render/testCtx'
import type { Scene } from '../render/scene'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { pathFromCurve } from './draw/newPath'
import { shapeCurve } from './draw/shapes'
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

const square = pathFromCurve('sq', shapeCurve('square', { x: 540, y: 960 }, 400).anchors, true)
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
  it('shows no hint under the scene while editing points or with Pause point on; the tooltip stays', () => {
    renderEditor()
    expect(screen.queryByRole('note')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Pause point' }))
    expect(screen.queryByRole('note')).toBeNull()
    expect(document.body.textContent ?? '').not.toContain('Click again to remove')
    const tip = screen.getByRole('tooltip')
    expect(tip.textContent).toBe('Click a point on the path to pause there')
    expect(bannedWordsIn(tip.textContent ?? '')).toEqual([])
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
  it('no key chooses a tool', () => {
    for (const key of ['v', 'f', 'p', 'm']) expect(keyAction(press(key))).toBeNull()
  })

  it('Escape steps back one thing at a time: the line being drawn, the point, the sub-tool, the toast, the selected path', () => {
    const store = createEditorStore(sceneWithSquare())
    const s = () => store.getState()
    s().showToast('hint', 'hi')
    s().setSubTool('pausePoint')
    s().selectPoint({ pathId: 'sq', index: 1 })
    s().setDraft({ points: [{ x: 1, y: 1 }], straight: false })
    runKeyAction('escape', store)
    expect(s().draft).toBeNull()
    expect(s().selectedPoint).not.toBeNull()
    runKeyAction('escape', store)
    expect(s().selectedPoint).toBeNull()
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

  it('Delete and Backspace remove the selected point in one undo step, and do nothing without one', () => {
    const store = createEditorStore(sceneWithSquare())
    const s = () => store.getState()
    expect(keyAction(press('Delete'))).toBe('removePoint')
    expect(keyAction(press('Backspace'))).toBe('removePoint')
    expect(runKeyAction('removePoint', store)).toBe(false)
    s().selectPoint({ pathId: 'sq', index: 0 })
    runKeyAction('removePoint', store)
    expect(s().document.paths[0].source?.anchors).toHaveLength(3)
    expect(s().undoStack).toHaveLength(1)
    expect(s().selectedPoint).toBeNull()
  })

  it('keys are left alone while typing', () => {
    expect(keyAction({ ...press('Delete'), target: { tagName: 'INPUT', type: 'text' } })).toBeNull()
    expect(keyAction({ ...press('Escape'), target: { tagName: 'TEXTAREA' } })).toBeNull()
  })
})
