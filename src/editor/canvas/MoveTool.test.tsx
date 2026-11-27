// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { callsNamed, createFakeCtx } from '../../render/testCtx'
import { ImageStore } from '../../render/imageStore'
import { renderScene } from '../../render/renderScene'
import type { Scene } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import type { EditorStoreApi } from '../../store/editorStore'
import { makePath } from '../../engine/testHelpers'
import { pathFromCurve } from '../draw/newPath'
import { squareCurve } from '../draw/testShapes'
import { MIN_PATH_SIZE, boundsOf } from '../draw/transformPath'
import { PreviewCanvas } from './PreviewCanvas'
import { ROTATE_CURSOR, cursorFor } from './MoveLayer'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// a square from 300,300 to 500,500 with a pause, on top; a line at y 800 under it
const square = { ...pathFromCurve('sq', squareCurve({ x: 400, y: 400 }, 200).anchors, true), pauses: [{ at: 0.3, seconds: 1 }] }
const line = makePath({ id: 'line', points: [{ x: 100, y: 800 }, { x: 900, y: 800 }] })
const base: Scene = {
  width: 1000,
  height: 1000,
  background: '#fff',
  paths: [square, line],
  objects: [{ id: 'o', pathId: 'sq', kind: 'shape', shape: 'circle', size: 80, fill: '#000' }],
}
const VIEW = { scale: 0.5, x: 100, y: 50 }
const at = (x: number, y: number) => ({ clientX: VIEW.x + x * VIEW.scale, clientY: VIEW.y + y * VIEW.scale })

function setup(scene: Scene = base): EditorStoreApi {
  const store = createEditorStore(scene)
  store.getState().setView(VIEW)
  render(
    <EditorStoreProvider store={store}>
      <PreviewCanvas loadImages={() => Promise.resolve()} />
    </EditorStoreProvider>,
  )
  return store
}
const layer = () => screen.getByTestId('draw-surface')
function drag(from: [number, number], to: [number, number], steps = 4) {
  fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, ...at(...from) })
  for (let k = 1; k <= steps; k++) fireEvent.pointerMove(layer(), { pointerId: 1, ...at(from[0] + ((to[0] - from[0]) * k) / steps, from[1] + ((to[1] - from[1]) * k) / steps) })
  fireEvent.pointerUp(layer(), { pointerId: 1, ...at(...to) })
}
const click = (x: number, y: number) => {
  fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, ...at(x, y) })
  fireEvent.pointerUp(layer(), { pointerId: 1, ...at(x, y) })
}
const sq = (store: EditorStoreApi) => store.getState().document.paths.find((p) => p.id === 'sq')
if (!sq) throw new Error('unreachable')

describe('Move tool: select', () => {
  it('clicking a line selects its path; clicking empty scene unselects it and clears the pause selection, with no undo step', () => {
    const store = setup()
    expect(store.getState().selectedPathId).toBe('sq')
    click(500, 800)
    expect(store.getState().selectedPathId).toBe('line')
    store.getState().selectPause({ pathId: 'line', index: 0 })
    click(50, 50)
    expect(store.getState().selectedPathId).toBeNull()
    expect(store.getState().selectedPause).toBeNull()
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('a hidden path cannot be clicked on the canvas and shows no box', () => {
    const store = setup()
    act(() => store.getState().toggleHidden('line'))
    click(500, 800)
    expect(store.getState().selectedPathId).toBeNull() // the hidden line is not there to click: this is empty scene
    act(() => {
      store.getState().selectPath('line')
    })
    expect(screen.queryByTestId('move-box')).toBeNull()
  })
})

describe('Move tool: box, move, resize', () => {
  it('draws the Figma 03 box round the selected path, with a resize handle on each corner, in screen pixels', () => {
    setup()
    const box = screen.getByTestId('move-box')
    // the box hugs the path (James, 2026-11-27): its edges sit on the path's own bounds, no gap
    expect(Number(box.getAttribute('x'))).toBe(VIEW.x + 300 * VIEW.scale)
    expect(Number(box.getAttribute('width'))).toBe(200 * VIEW.scale)
    const corner = screen.getByTestId('resize-handle')
    // 6 x 6, centred on the corner
    expect(Number(corner.getAttribute('x')) + 3).toBe(VIEW.x + 500 * VIEW.scale)
    expect(Number(corner.getAttribute('y')) + 3).toBe(VIEW.y + 500 * VIEW.scale)
    expect(Number(corner.getAttribute('width'))).toBe(6)
    expect(Number(corner.getAttribute('height'))).toBe(6)
  })

  it('dragging inside the box moves the whole path in one undo step; pauses and objects stay', () => {
    const store = setup()
    drag([400, 400], [460, 380])
    const moved = sq(store)
    expect(boundsOf(moved?.points ?? [])).toEqual({ left: 360, top: 280, right: 560, bottom: 480 })
    expect(moved?.source?.anchors[0].p).toEqual({ x: 360, y: 280 })
    expect(moved?.pauses).toEqual(square.pauses)
    expect(store.getState().document.objects).toBe(base.objects)
    expect(store.getState().undoStack).toHaveLength(1)
    store.getState().undo()
    expect(store.getState().document).toBe(base)
  })

  it('a click without moving changes nothing', () => {
    const store = setup()
    click(400, 400)
    expect(store.getState().document).toBe(base)
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('the corner handle resizes about the top-left and keeps the proportions, in one undo step', () => {
    const store = setup()
    drag([500, 500], [700, 600])
    expect(boundsOf(sq(store)?.points ?? [])).toEqual({ left: 300, top: 300, right: 700, bottom: 700 })
    expect(sq(store)?.pauses).toEqual(square.pauses)
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('every corner handle resizes like the bottom-right one; the opposite corner stays fixed (James, 2026-11-25)', () => {
    const cases: [[number, number], [number, number], { left: number; top: number; right: number; bottom: number }][] = [
      [[300, 300], [100, 200], { left: 100, top: 100, right: 500, bottom: 500 }], // top-left: bottom-right stays
      [[500, 300], [700, 200], { left: 300, top: 100, right: 700, bottom: 500 }], // top-right: bottom-left stays
      [[300, 500], [100, 600], { left: 100, top: 300, right: 500, bottom: 700 }], // bottom-left: top-right stays
    ]
    for (const [from, to, want] of cases) {
      const store = setup()
      drag(from, to)
      expect(boundsOf(sq(store)?.points ?? [])).toEqual(want)
      const dot = store.getState().document.objects.find((o) => o.id === 'o')
      expect(dot?.kind === 'shape' && dot.size).toBe(160) // its objects scale with it
      expect(store.getState().undoStack).toHaveLength(1)
      cleanup()
    }
  })

  it('dragging an edge line stretches the path; the opposite edge stays; its objects keep their size; one undo step', () => {
    const cases: [[number, number], [number, number], { left: number; top: number; right: number; bottom: number }][] = [
      [[520, 400], [620, 400], { left: 300, top: 300, right: 600, bottom: 500 }], // right edge: wider
      [[280, 400], [180, 400], { left: 200, top: 300, right: 500, bottom: 500 }], // left edge: wider to the left
      [[400, 280], [400, 180], { left: 300, top: 200, right: 500, bottom: 500 }], // top edge: taller
      [[400, 520], [400, 560], { left: 300, top: 300, right: 500, bottom: 540 }], // bottom edge: taller
      [[520, 400], [460, 400], { left: 300, top: 300, right: 440, bottom: 500 }], // right edge: narrower
    ]
    for (const [from, to, want] of cases) {
      const store = setup()
      drag(from, to)
      const b = boundsOf(sq(store)?.points ?? [])
      for (const k of ['left', 'top', 'right', 'bottom'] as const) expect(b?.[k]).toBeCloseTo(want[k], 9)
      const dot = store.getState().document.objects.find((o) => o.id === 'o')
      expect(dot?.kind === 'shape' && dot.size).toBe(80) // only the path stretches
      expect(store.getState().undoStack).toHaveLength(1)
      cleanup()
    }
  })

  it('the edge lines show the left-right or up-down resize cursor, with a few px of slack either side', () => {
    setup()
    for (const [x, y, cursor] of [
      [520, 400, 'ew-resize'],
      [524, 330, 'ew-resize'], // 4 px outside the right edge on screen
      [280, 450, 'ew-resize'],
      [400, 280, 'ns-resize'],
      [350, 522, 'ns-resize'], // 3 px outside the bottom edge on screen
    ] as const) {
      fireEvent.pointerMove(layer(), { pointerId: 1, ...at(x, y) })
      expect(layer().style.cursor).toBe(cursor)
    }
    fireEvent.pointerMove(layer(), { pointerId: 1, ...at(508, 400) })
    expect(layer().style.cursor).toBe('pointer') // on the path's own line (it touches its box): the line wins
    fireEvent.pointerMove(layer(), { pointerId: 1, ...at(400, 400) })
    expect(layer().style.cursor).toBe('move')
    fireEvent.pointerMove(layer(), { pointerId: 1, ...at(500, 500) })
    expect(layer().style.cursor).toBe('nwse-resize') // corners still scale evenly
  })

  it('never resizes below the minimum size', () => {
    const store = setup()
    drag([500, 500], [84, 84])
    const b = boundsOf(sq(store)?.points ?? [])
    expect(b && b.right - b.left).toBeCloseTo(MIN_PATH_SIZE, 9)
  })

  it('the centre of the path stays inside the scene', () => {
    const store = setup()
    drag([400, 400], [3000, 400])
    const b = boundsOf(sq(store)?.points ?? [])
    expect(b && (b.left + b.right) / 2).toBe(1000)
  })

  it('arrow keys on the box move the path by 1, or 10 with Shift, each press one undo step', () => {
    const store = setup()
    const box = screen.getByTestId('move-box')
    fireEvent.keyDown(box, { key: 'ArrowRight' })
    fireEvent.keyDown(box, { key: 'ArrowDown', shiftKey: true })
    expect(boundsOf(sq(store)?.points ?? [])?.left).toBe(301)
    expect(boundsOf(sq(store)?.points ?? [])?.top).toBe(310)
    expect(store.getState().undoStack).toHaveLength(2)
    expect(box.getAttribute('tabindex')).toBe('0')
    expect(box.getAttribute('aria-label')).toContain('arrow keys')
  })

  it('a plain path (no editable points) can be moved too', () => {
    const store = setup()
    click(500, 800)
    drag([500, 800], [500, 700])
    expect(store.getState().document.paths[1].points).toEqual([{ x: 100, y: 700 }, { x: 900, y: 700 }])
  })

  it('resizing scales the path\'s objects too, in one undo step, and preview and export draw them the same size', () => {
    const store = setup()
    drag([500, 500], [700, 600]) // twice the size
    const dot = store.getState().document.objects.find((o) => o.id === 'o')
    expect(dot?.kind === 'shape' && dot.size).toBe(160)
    expect(store.getState().undoStack).toHaveLength(1)
    const radii = (showPaths: boolean) => {
      const { ctx, calls } = createFakeCtx()
      renderScene(ctx, store.getState().document, 0, { scale: 1, showPaths, images: new ImageStore() })
      return callsNamed(calls, 'arc').map((c) => c[3])
    }
    expect(radii(false)).toContain(80)
    expect(radii(true).filter((r) => r === 80)).toEqual(radii(false).filter((r) => r === 80))
    act(() => store.getState().undo())
    expect(store.getState().document).toBe(base)
  })

  it('just outside any corner the cursor turns into the rotate cursor; on any corner handle it is the resize cursor', () => {
    setup()
    for (const [x, y] of [
      [528, 272],
      [272, 272],
      [272, 528],
      [528, 528],
    ] as const) {
      fireEvent.pointerMove(layer(), { pointerId: 1, ...at(x, y) })
      expect(layer().style.cursor).toBe(ROTATE_CURSOR)
    }
    for (const [x, y, cursor] of [
      // on the tiny handles at the box's own corners, 8 px round each still resizes
      [500, 500, 'nwse-resize'],
      [300, 300, 'nwse-resize'],
      [500, 300, 'nesw-resize'],
      [300, 500, 'nesw-resize'],
      [508, 508, 'nwse-resize'],
    ] as const) {
      fireEvent.pointerMove(layer(), { pointerId: 1, ...at(x, y) })
      expect(layer().style.cursor).toBe(cursor)
    }
    fireEvent.pointerMove(layer(), { pointerId: 1, ...at(560, 560) }) // too far out
    expect(layer().style.cursor).toBe('default')
  })

  it('dragging in the ring rotates the whole path about the box centre in one undo step; the box turns with it', () => {
    const store = setup()
    drag([528, 272], [528, 528]) // from -45 to +45 degrees round 400,400
    const p = sq(store)
    expect(p?.rotation).toBeCloseTo(Math.PI / 2, 9)
    expect(p?.source?.anchors[0].p.x).toBeCloseTo(500, 6)
    expect(p?.source?.anchors[0].p.y).toBeCloseTo(300, 6)
    expect(p?.pauses).toEqual(square.pauses)
    expect(store.getState().undoStack).toHaveLength(1)
    expect(screen.getByTestId('move-box-frame').getAttribute('transform')).toMatch(/^rotate\(90(\.0+\d*)? /)
    act(() => store.getState().undo())
    expect(store.getState().document).toBe(base)
  })

  it('Shift while rotating snaps to 15 degrees', () => {
    const store = setup()
    const r = Math.hypot(128, 128)
    const a = (5 * Math.PI) / 180 // the pointer ends 50 degrees round from where it started
    fireEvent.pointerDown(layer(), { button: 0, pointerId: 1, ...at(528, 272) })
    fireEvent.pointerMove(layer(), { pointerId: 1, shiftKey: true, ...at(400 + r * Math.cos(a), 400 + r * Math.sin(a)) })
    fireEvent.pointerUp(layer(), { pointerId: 1 })
    expect(sq(store)?.rotation).toBeCloseTo((45 * Math.PI) / 180, 9)
  })

  it('shows the right cursor', () => {
    expect(cursorFor({ kind: 'corner', pathId: 'a', corner: 2 })).toBe('nwse-resize')
    expect(cursorFor({ kind: 'corner', pathId: 'a', corner: 0 })).toBe('nwse-resize')
    expect(cursorFor({ kind: 'corner', pathId: 'a', corner: 1 })).toBe('nesw-resize')
    expect(cursorFor({ kind: 'corner', pathId: 'a', corner: 3 })).toBe('nesw-resize')
    expect(cursorFor({ kind: 'box', pathId: 'a' })).toBe('move')
    expect(cursorFor({ kind: 'line', pathId: 'a', at: 0 })).toBe('pointer')
    expect(cursorFor({ kind: 'empty' })).toBe('default')
  })
})
