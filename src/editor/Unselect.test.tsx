// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { preparePath, rawPose } from '../engine'
import { makePath } from '../engine/testHelpers'
import { createFakeCtx } from '../render/testCtx'
import type { Scene } from '../render/scene'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import type { EditorStoreApi } from '../store/editorStore'
import { pathFromCurve } from './draw/newPath'
import { objectAt } from './draw/objectHit'
import { squareCurve } from './draw/testShapes'
import { Editor } from './Editor'
import { runKeyAction } from './useKeyboard'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// a square on top (selected at start) and a line under it with a circle object that stands still at its start (speed 0, t 0)
const square = pathFromCurve('sq', squareCurve({ x: 500, y: 400 }, 200).anchors, true)
const line = makePath({ id: 'line', points: [{ x: 100, y: 800 }, { x: 900, y: 800 }], motion: { speed: 0 } })
const base: Scene = { width: 1000, height: 1000, background: '#fff', paths: [square, line], objects: [{ id: 'dot', pathId: 'line', kind: 'shape', shape: 'circle', size: 80, fill: '#000' }] }
const VIEW = { scale: 0.5, x: 100, y: 50 }
const at = (x: number, y: number) => ({ clientX: VIEW.x + x * VIEW.scale, clientY: VIEW.y + y * VIEW.scale })

function setup(): EditorStoreApi {
  const store = createEditorStore(base)
  store.getState().setView(VIEW)
  store.getState().setPlaying(false)
  render(
    <EditorStoreProvider store={store}>
      <Editor loadImages={() => Promise.resolve()} />
    </EditorStoreProvider>,
  )
  return store
}
const surface = () => screen.getByTestId('draw-surface')
const click = (x: number, y: number) => {
  fireEvent.pointerDown(surface(), { button: 0, pointerId: 1, ...at(x, y) })
  fireEvent.pointerUp(surface(), { pointerId: 1, ...at(x, y) })
}

describe('clicking away unselects', () => {
  it('a click on empty scene unselects: no row outline, no box, no points, no sub-tool bar, and no undo step', () => {
    const store = setup()
    expect(screen.getByTestId('move-box')).toBeTruthy()
    expect(screen.queryByRole('toolbar', { name: 'Path tools' })).toBeNull() // no sub-tool bar at all now
    act(() => click(800, 150))
    expect(store.getState().selectedPathId).toBeNull()
    expect(document.querySelector('.dm-row--selected')).toBeNull()
    expect(screen.queryByTestId('move-box')).toBeNull()
    expect(screen.queryAllByTestId(/^point-/)).toHaveLength(0)
    expect(screen.queryByRole('toolbar', { name: 'Path tools' })).toBeNull()
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('a click on the empty workspace around the scene unselects too', () => {
    const store = setup()
    act(() => click(-150, 500)) // left of the scene
    expect(store.getState().selectedPathId).toBeNull()
  })

  it('a click on a line, a point or inside the box does not unselect', () => {
    const store = setup()
    act(() => click(400, 300)) // the square's top-left point
    expect(store.getState().selectedPathId).toBe('sq')
    act(() => click(500, 400)) // inside the box
    expect(store.getState().selectedPathId).toBe('sq')
    act(() => click(500, 300)) // the square's top line
    expect(store.getState().selectedPathId).toBe('sq')
  })

  it('a click on a moving object selects its path instead of unselecting', () => {
    const store = setup()
    const pose = rawPose(line, preparePath(line.points), 0, 0, 'dot')
    expect(objectAt(base, 0, { x: pose.x + 30, y: pose.y }, new Set())).toEqual({ objectId: 'dot', pathId: 'line' })
    act(() => click(pose.x + 30, pose.y - 30))
    expect(store.getState().selectedPathId).toBe('line')
  })

  it('clicks in the panels and bars never unselect, so the selected path can still be changed there', () => {
    const store = setup()
    fireEvent.click(screen.getByRole('radio', { name: /Steady/ }))
    fireEvent.click(screen.getByRole('button', { name: /More options/ }))
    fireEvent.click(screen.getByRole('switch', { name: 'Loop' }))
    fireEvent.pointerDown(screen.getByRole('banner', { name: 'Top bar' }))
    fireEvent.pointerDown(screen.getByRole('contentinfo', { name: 'Playback' }))
    expect(store.getState().selectedPathId).toBe('sq')
    expect(store.getState().document.paths[0].feel).toBe('steady')
  })

  it('Escape unselects when nothing else is going on, and not while a Motion Stack row is dragged', () => {
    const store = setup()
    act(() => {
      fireEvent.mouseDown(screen.getByRole('button', { name: /^Move Path 1 / }), { button: 0, clientY: 10 })
    })
    expect(document.querySelector('.dm-stack__list--dragging')).not.toBeNull()
    act(() => void runKeyAction('escape', store))
    expect(store.getState().selectedPathId).toBe('sq')
    act(() => void fireEvent.keyDown(window, { key: 'Escape' })) // the drag takes this Escape: it is cancelled
    act(() => void fireEvent.mouseUp(window))
    const steps = store.getState().undoStack.length
    act(() => void runKeyAction('escape', store))
    expect(store.getState().selectedPathId).toBeNull()
    expect(store.getState().undoStack).toHaveLength(steps)
  })

  it('with nothing selected the right panel shows the Scene card', () => {
    const store = setup()
    act(() => store.getState().selectPath(null))
    expect(screen.getByRole('heading', { level: 2, name: 'Scene 1' })).toBeTruthy()
  })
})
