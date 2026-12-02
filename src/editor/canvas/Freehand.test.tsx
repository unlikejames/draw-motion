// @vitest-environment jsdom
import { straightLine } from '../draw/smoothFreehand'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../../render/testCtx'
import type { Call as FakeCall } from '../../render/testCtx'
import type { Scene } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import type { EditorStoreApi } from '../../store/editorStore'
import { makePath } from '../../engine/testHelpers'
import { FLATNESS, flatten, nearestOnPolyline } from '../draw/bezier'
import { fitTolerance } from '../draw/newPath'
import { TOAST_OUTSIDE, TOAST_SHIFT } from '../Toasts'
import { PreviewCanvas } from './PreviewCanvas'
import { takeFirstDrawing } from './DrawLayer'
import { DRAFT_ID, draftPath, extendDraft, finishDraft, startDraft } from '../tools/freehandTool'

let calls: FakeCall[] = []
beforeEach(() => {
  const fake = createFakeCtx()
  calls = fake.calls
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fake.ctx as unknown as CanvasRenderingContext2D)
  window.localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const base: Scene = {
  width: 1000,
  height: 1000,
  background: '#fff',
  paths: [makePath({ id: 'old', points: [{ x: 0, y: 900 }, { x: 1000, y: 900 }] })],
  objects: [],
}
const VIEW = { scale: 0.5, x: 100, y: 50 }
/** A scene point on screen (workspace pixels), for this test's view. */
const at = (x: number, y: number) => ({ clientX: VIEW.x + x * VIEW.scale, clientY: VIEW.y + y * VIEW.scale })

function setup(scene: Scene = base): EditorStoreApi {
  const store = createEditorStore(scene)
  store.getState().setView(VIEW)
  store.getState().setTool('freehand')
  render(
    <EditorStoreProvider store={store}>
      <PreviewCanvas loadImages={() => Promise.resolve()} />
    </EditorStoreProvider>,
  )
  return store
}

const layer = () => screen.getByTestId('draw-surface')

function drag(points: [number, number][], opts: { shift?: boolean } = {}) {
  const [first, ...rest] = points
  fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, shiftKey: !!opts.shift, ...at(...first) })
  for (const p of rest) fireEvent.pointerMove(layer(), { pointerId: 1, shiftKey: !!opts.shift, ...at(...p) })
  fireEvent.pointerUp(layer(), { pointerId: 1, ...at(...points[points.length - 1]) })
}

const wave: [number, number][] = Array.from({ length: 60 }, (_, k) => [100 + k * 12, 400 + Math.sin(k / 6) * 120])

describe('Freehand', () => {
  it('a drag adds a fitted path on top of the Motion Stack, selected, with the tool back to Move, in one undo step', () => {
    const store = setup()
    drag(wave)
    const s = store.getState()
    expect(s.document.paths.map((p) => p.id)).toEqual(['path-1', 'old'])
    expect(s.selectedPathId).toBe('path-1')
    expect(s.tool).toBe('move')
    expect(s.undoStack).toHaveLength(1)
    const made = s.document.paths[0]
    expect(made.source?.anchors.length).toBeLessThan(20)
    expect(made.source?.anchors[0].p).toEqual({ x: 100, y: 400 })
    expect(s.document.objects).toEqual([])
    // the drawn points stay close to the fitted line
    const flat = flatten(made.source?.anchors ?? [], false)
    for (const [x, y] of wave) expect(nearestOnPolyline(flat, { x, y })?.distance ?? 0).toBeLessThanOrEqual(fitTolerance(VIEW.scale) + FLATNESS + 1e-6)
    expect(s.draft).toBeNull()
  })

  it('a drag that starts outside the scene adds nothing and shows the red toast', () => {
    const store = setup()
    drag([[-50, 400], [300, 400], [600, 400]])
    expect(store.getState().document).toBe(base)
    expect(store.getState().toast).toMatchObject({ kind: 'error', text: TOAST_OUTSIDE })
  })

  it('leaving the scene during a drag keeps the line at the edge', () => {
    const store = setup()
    drag([[800, 500], [950, 500], [1300, 500], [1400, 520]])
    const pts = store.getState().document.paths[0].points
    for (const p of pts) expect(p.x).toBeLessThanOrEqual(1000)
    expect(pts[pts.length - 1].x).toBe(1000)
  })

  it('with Shift the line is straight: two corner points from the start, turned to the nearest 45 degrees', () => {
    const store = setup()
    drag(wave, { shift: true })
    const anchors = store.getState().document.paths[0].source?.anchors
    const end = straightLine({ x: wave[0][0], y: wave[0][1] }, { x: wave[59][0], y: wave[59][1] })[1]
    expect(anchors).toEqual([
      { p: { x: wave[0][0], y: wave[0][1] }, smooth: false },
      { p: end, smooth: false },
    ])
    const [a, b] = anchors ?? []
    const angle = (Math.atan2((b?.p.y ?? 0) - (a?.p.y ?? 0), (b?.p.x ?? 0) - (a?.p.x ?? 0)) * 180) / Math.PI
    expect(Math.abs(angle % 45)).toBeLessThan(1e-6)
  })

  it('pressing Shift in the middle of a drag switches to a straight line at once', () => {
    const store = setup()
    fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, ...at(100, 100) })
    fireEvent.pointerMove(layer(), { pointerId: 1, ...at(300, 300) })
    fireEvent.keyDown(window, { key: 'Shift' })
    expect(store.getState().draft?.straight).toBe(true)
    fireEvent.keyUp(window, { key: 'Shift' })
    expect(store.getState().draft?.straight).toBe(false)
  })

  it('a tiny drag adds nothing', () => {
    const store = setup()
    drag([[500, 500], [502, 501]])
    expect(store.getState().document).toBe(base)
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('a cancelled pointer drops the line', () => {
    const store = setup()
    fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, ...at(100, 100) })
    fireEvent.pointerMove(layer(), { pointerId: 1, ...at(400, 300) })
    fireEvent.pointerCancel(layer(), { pointerId: 1 })
    expect(store.getState().document).toBe(base)
    expect(store.getState().draft).toBeNull()
  })

  it('the first drawing ever shows the Shift hint, and only once', () => {
    const store = setup()
    drag(wave)
    expect(store.getState().toast).toMatchObject({ kind: 'hint', text: TOAST_SHIFT })
    act(() => {
      store.getState().dismissToast(store.getState().toast?.id ?? 0)
      store.getState().setTool('freehand')
    })
    drag(wave)
    expect(store.getState().toast).toBeNull()
  })

  it('takeFirstDrawing falls back to once per page when storage fails', () => {
    const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => undefined }
    const first = takeFirstDrawing(broken)
    const second = takeFirstDrawing(broken)
    expect([first, second].filter(Boolean).length).toBeLessThanOrEqual(1)
    expect(second).toBe(false)
  })

  it('while drawing, the other lines fade to 20% and the line being drawn is at full strength', () => {
    const store = setup()
    fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, ...at(100, 100) })
    calls.length = 0
    fireEvent.pointerMove(layer(), { pointerId: 1, ...at(400, 300) })
    expect(store.getState().draft?.points).toHaveLength(2)
    expect(calls).toContainEqual(['set:globalAlpha', 0.2])
    fireEvent.pointerUp(layer(), { pointerId: 1, ...at(400, 300) })
    calls.length = 0
    act(() => store.getState().setView({ ...VIEW }))
    expect(calls.some((c) => c[0] === 'set:globalAlpha' && c[1] === 0.2)).toBe(false)
  })

  it('drawing lands in the right place at another zoom and pan', () => {
    const store = setup()
    act(() => store.getState().setView({ scale: 2, x: -300, y: 10 }))
    fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, clientX: -300 + 2 * 200, clientY: 10 + 2 * 250 })
    fireEvent.pointerMove(layer(), { pointerId: 1, clientX: -300 + 2 * 260, clientY: 10 + 2 * 250 })
    fireEvent.pointerUp(layer(), { pointerId: 1 })
    expect(store.getState().document.paths[0].points[0]).toEqual({ x: 200, y: 250 })
  })

  it('with the Move tool a drag on empty scene draws nothing', () => {
    const store = setup()
    act(() => store.getState().setTool('move'))
    expect(layer().className).toContain('dm-drawlayer--move')
    drag([[200, 200], [400, 300], [600, 200]])
    expect(store.getState().document).toBe(base)
    expect(store.getState().draft).toBeNull()
  })
})

describe('freehand steps', () => {
  it('startDraft refuses a start outside the scene or a bad number', () => {
    expect(startDraft({ x: -1, y: 5 }, base)).toBeNull()
    expect(startDraft({ x: NaN, y: 5 }, base)).toBeNull()
    expect(startDraft({ x: 5, y: 5 }, base)).toEqual({ points: [{ x: 5, y: 5 }], straight: false })
  })

  it('extendDraft skips points closer than 2 screen pixels and stops at the point cap', () => {
    const d = { points: [{ x: 0, y: 0 }], straight: false }
    expect(extendDraft(d, { x: 1, y: 0 }, false, 1, base)).toBe(d)
    expect(extendDraft(d, { x: 3, y: 0 }, false, 1, base).points).toHaveLength(2)
    const full = { points: Array.from({ length: 5000 }, (_, k) => ({ x: k / 10, y: 0 })), straight: false }
    expect(extendDraft(full, { x: 900, y: 0 }, false, 1, base).points).toHaveLength(5000)
  })

  it('the draft is drawn as a temporary path and a short one is not finished', () => {
    expect(draftPath({ points: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 9, y: 9 }], straight: true }).points).toEqual([{ x: 0, y: 0 }, { x: 9, y: 9 }])
    expect(draftPath({ points: [{ x: 0, y: 0 }], straight: false }).id).toBe(DRAFT_ID)
    expect(finishDraft({ points: [{ x: 0, y: 0 }, { x: 3, y: 0 }], straight: false }, 1, base)).toBeNull()
  })
})
