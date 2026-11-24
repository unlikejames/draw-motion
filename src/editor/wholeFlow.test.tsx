// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PoseCache } from '../engine'
import { planExport } from '../export/plan'
import { planGif } from '../export/gif'
import { ImageStore } from '../render/imageStore'
import { renderScene } from '../render/renderScene'
import type { Scene } from '../render/scene'
import { createFakeCtx } from '../render/testCtx'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import type { EditorStoreApi } from '../store/editorStore'
import { addPause } from '../store/documentEdits'
import { addAnchorNear, moveAnchor, moveHandle, removeAnchor, setSmooth } from './draw/anchorEdits'
import { movePathFrom, resizePathFrom } from './draw/transformPath'
import { Editor } from './Editor'
import { addShapePath } from './ToolsPanel'
import { finishDraft } from './tools/freehandTool'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const empty: Scene = { width: 1080, height: 1920, background: '#EFE9E1', paths: [], objects: [] }
const wave = Array.from({ length: 80 }, (_, k) => ({ x: 100 + k * 10, y: 900 + Math.sin(k / 8) * 200 }))

/** Every step of the flow, done through the store as the editor does them. */
function runFlow(store: EditorStoreApi) {
  const s = () => store.getState()
  const drawn = finishDraft({ points: wave, straight: false }, 0.34, s().document)
  if (!drawn) throw new Error('nothing drawn')
  s().addFinishedPath(drawn) // freehand
  addShapePath(store, 'star') // a shape
  const star = s().document.paths[0]
  const a = star.source?.anchors[0]
  if (!a) throw new Error('no point')
  s().edit(moveAnchor(star.id, 0, { x: a.p.x + 30, y: a.p.y - 20 })) // drag a point
  s().edit(setSmooth(star.id, 1, true)) // Alt-click
  s().edit(moveHandle(star.id, 1, 'out', { x: 40, y: 10 })) // bend
  const line = s().document.paths[1]
  s().edit(addAnchorNear(line.id, line.points[30])) // Add point
  s().edit(removeAnchor(line.id, 1)) // Remove point
  s().edit(addPause(line.id, 0.4, 1)) // Pause point
  s().beginGesture() // move the star (one drag)
  const before = s().document.paths[0]
  for (let k = 1; k <= 5; k++) s().edit(movePathFrom(before, { x: k * 10, y: k * 5 }))
  s().endGesture()
  s().beginGesture() // resize it (one drag)
  const moved = s().document.paths[0]
  for (let k = 1; k <= 5; k++) s().edit(resizePathFrom(moved, { x: k * 20, y: k * 20 }))
  s().endGesture()
}

describe('the whole flow', () => {
  it('draw, add a shape, edit points, add and remove a point, pause, move, resize: undo all gives the first document, redo all the last', () => {
    const store = createEditorStore(empty)
    runFlow(store)
    const last = store.getState().document
    const steps = store.getState().undoStack.length
    expect(steps).toBe(10) // one undo step per action
    for (let k = 0; k < steps; k++) store.getState().undo()
    expect(store.getState().document).toEqual(empty)
    for (let k = 0; k < steps; k++) store.getState().redo()
    expect(store.getState().document).toEqual(last)
  })

  it('[PBT] any run of drawing actions, then undo all, gives exactly the first document', () => {
    type Op = (s: EditorStoreApi) => void
    const op: fc.Arbitrary<Op> = fc.oneof(
      fc.constantFrom('square', 'circle', 'star', 'spiral' as const).map((k): Op => (s) => addShapePath(s, k)),
      fc.tuple(fc.nat(9), fc.integer({ min: -50, max: 50 })).map(([i, d]): Op => (s) => {
        const p = s.getState().document.paths[0]
        const a = p?.source?.anchors[i % (p.source.anchors.length || 1)]
        if (p && a) s.getState().edit(moveAnchor(p.id, i % p.source!.anchors.length, { x: a.p.x + d, y: a.p.y - d }))
      }),
      fc.nat(9).map((i): Op => (s) => {
        const p = s.getState().document.paths[0]
        if (p?.source) s.getState().edit(removeAnchor(p.id, i % p.source.anchors.length))
      }),
      fc.double({ min: 0, max: 1, noNaN: true }).map((at): Op => (s) => {
        const p = s.getState().document.paths[0]
        if (p) s.getState().edit(addPause(p.id, at))
      }),
      fc.integer({ min: -100, max: 100 }).map((d): Op => (s) => {
        const p = s.getState().document.paths[0]
        if (p) s.getState().edit(movePathFrom(p, { x: d, y: d }))
      }),
      fc.constant<Op>((s) => {
        const d = finishDraft({ points: wave, straight: false }, 0.5, s.getState().document)
        if (d) s.getState().addFinishedPath(d)
      }),
    )
    fc.assert(
      fc.property(fc.array(op, { maxLength: 15 }), (ops) => {
        const store = createEditorStore(empty)
        for (const o of ops) o(store)
        while (store.getState().undoStack.length > 0) store.getState().undo()
        expect(store.getState().document).toEqual(empty)
      }),
      { numRuns: 40 },
    )
  })
})

describe('editing data never reaches the video', () => {
  /** The scene without the editor-only data: what an older version of the app would have. */
  const strip = (scene: Scene): Scene => ({
    ...scene,
    paths: scene.paths.map((p) => {
      const copy = { ...p }
      delete copy.source
      return copy
    }),
  })

  it('a scene with editable points draws exactly the same frames as the same scene without them, and has the same export size and length', () => {
    const store = createEditorStore({ ...empty, objects: [] })
    runFlow(store)
    const scene: Scene = {
      ...store.getState().document,
      objects: store.getState().document.paths.map((p, k) => ({ id: `o${k}`, pathId: p.id, kind: 'shape' as const, shape: 'circle' as const, size: 60, fill: '#6366F1' })),
    }
    const plain = strip(scene)
    expect(plain.paths.some((p) => 'source' in p)).toBe(false)
    const frames = (s: Scene) => {
      const { ctx, calls } = createFakeCtx()
      const cache = new PoseCache()
      for (let n = 0; n < 30; n++) renderScene(ctx, s, (n * 1000) / 30, { scale: 1, showPaths: false, images: new ImageStore(), cache })
      return calls
    }
    expect(frames(scene)).toEqual(frames(plain))
    expect(planExport(scene, { fps: 30, loops: 1 })).toEqual(planExport(plain, { fps: 30, loops: 1 }))
    expect(planGif(scene, { fps: 30, loops: 1 })).toEqual(planGif(plain, { fps: 30, loops: 1 }))
  })
})

describe('the new controls in the full editor', () => {
  it('every new control has a name, and points and the box can be reached by keyboard', () => {
    const store = createEditorStore(empty)
    render(
      <EditorStoreProvider store={store}>
        <Editor loadImages={() => Promise.resolve()} />
      </EditorStoreProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Circle' }))
    const points = screen.getAllByRole('button', { name: /^Point \d of 4/ })
    expect(points).toHaveLength(4)
    for (const p of points) expect(p.getAttribute('tabindex')).toBe('0')
    expect(screen.getByRole('button', { name: /arrow keys move it, Shift for bigger steps/ })).toBeTruthy()
    for (const name of ['Add point', 'Remove point', 'Pause point', 'Square', 'Circle', 'Star', 'Spiral']) expect(screen.getByRole('button', { name })).toBeTruthy()
    act(() => void store.getState().showToast('hint', 'hello'))
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
  })
})
