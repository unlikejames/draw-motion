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
import { addPause, removePause } from '../store/documentEdits'
import { movePathFrom, resizePathFrom, rotatePathFrom } from './draw/transformPath'
import { moveBox } from './draw/hitTest'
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
  const line = s().document.paths[1]
  s().edit(addPause(line.id, 0.4, 1)) // Pause point
  s().edit(addPause(line.id, 0.7, 1)) // another one
  s().edit((scene) => ({ ...scene, paths: scene.paths.map((p) => (p.id === line.id ? { ...p, pauses: p.pauses.map((q, k) => (k === 0 ? { ...q, seconds: 2.5 } : q)) } : p)) })) // typed seconds
  s().edit(removePause(line.id, 1)) // the x on a marker
  const star = s().document.paths[0]
  const box = moveBox(star, 1)
  if (!box) throw new Error('no box')
  s().beginGesture() // rotate the star (one drag)
  for (let k = 1; k <= 5; k++) s().edit(rotatePathFrom(star, box.center, k * 0.1, false))
  s().endGesture()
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
  it('draw, add a shape, pause points (add, set seconds, remove), rotate, move, resize: undo all gives the first document, redo all the last', () => {
    const store = createEditorStore(empty)
    runFlow(store)
    const last = store.getState().document
    const steps = store.getState().undoStack.length
    expect(steps).toBe(9) // one undo step per action
    for (let k = 0; k < steps; k++) store.getState().undo()
    expect(store.getState().document).toEqual(empty)
    for (let k = 0; k < steps; k++) store.getState().redo()
    expect(store.getState().document).toEqual(last)
  })

  it('[PBT] any run of drawing actions, then undo all, gives exactly the first document', () => {
    type Op = (s: EditorStoreApi) => void
    const op: fc.Arbitrary<Op> = fc.oneof(
      fc.constantFrom('square', 'circle', 'star', 'spiral' as const).map((k): Op => (s) => addShapePath(s, k)),
      fc.double({ min: -3, max: 3, noNaN: true }).map((turn): Op => (s) => {
        const p = s.getState().document.paths[0]
        const b = p ? moveBox(p, 1) : null
        if (p && b) s.getState().edit(rotatePathFrom(p, b.center, turn, false))
      }),
      fc.nat(9).map((i): Op => (s) => {
        const p = s.getState().document.paths[0]
        if (p && p.pauses.length > 0) s.getState().edit(removePause(p.id, i % p.pauses.length))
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

  it('a scene with editor-only data (curve, turn) draws exactly the same frames as the same scene without them, and has the same export size and length', () => {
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
  it('every new control has a name, and the box can be reached by keyboard; there are no point buttons', () => {
    const store = createEditorStore(empty)
    render(
      <EditorStoreProvider store={store}>
        <Editor loadImages={() => Promise.resolve()} />
      </EditorStoreProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Circle path' }))
    expect(screen.queryAllByRole('button', { name: /^Point \d/ })).toHaveLength(0)
    expect(screen.getByRole('button', { name: /arrow keys move it, Shift for bigger steps/ })).toBeTruthy()
    for (const name of ['Pause point', 'Square path', 'Circle path', 'Star path', 'Spiral path']) expect(screen.getByRole('button', { name })).toBeTruthy()
    act(() => void store.getState().showToast('hint', 'hello'))
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
  })
})
