import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { makePath } from '../engine/testHelpers'
import type { Scene } from '../render/scene'
import { createEditorStore } from './editorStore'
import type { EditorStoreApi, SubToolId, ToolId } from './editorStore'
import { MAX_HISTORY } from './history'
import { makeTestScene, withBackground } from './testScene'

const colour = (n: number) => `#${n.toString(16).padStart(6, '0')}`

describe('editor store: edits and history', () => {
  it('starts with the first path selected, Move active and playing', () => {
    const s = createEditorStore(makeTestScene()).getState()
    expect(s.selectedPathId).toBe('p1')
    expect(s.tool).toBe('move')
    expect(s.playing).toBe(true)
    expect(s.undoStack).toEqual([])
  })

  it('an edit adds one undo step; undo and redo walk it', () => {
    const store = createEditorStore(makeTestScene())
    const first = store.getState().document
    store.getState().edit(withBackground('#111111'))
    expect(store.getState().undoStack).toHaveLength(1)
    store.getState().undo()
    expect(store.getState().document).toBe(first)
    expect(store.getState().redoStack).toHaveLength(1)
    store.getState().redo()
    expect(store.getState().document.background).toBe('#111111')
  })

  it('an edit that changes nothing adds no step', () => {
    const store = createEditorStore(makeTestScene())
    store.getState().edit((s) => ({ ...s }))
    store.getState().edit(withBackground(store.getState().document.background))
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('a new edit empties redo', () => {
    const store = createEditorStore(makeTestScene())
    store.getState().edit(withBackground('#111111'))
    store.getState().undo()
    store.getState().edit(withBackground('#222222'))
    expect(store.getState().redoStack).toEqual([])
  })

  it('snapshots never change afterwards', () => {
    const store = createEditorStore(makeTestScene())
    const before = JSON.stringify(store.getState().document)
    store.getState().edit(withBackground('#111111'))
    expect(JSON.stringify(store.getState().undoStack[0])).toBe(before)
  })

  it('[PBT] undoing every edit gives the first document and redoing gives the last', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 0xffffff }), { maxLength: MAX_HISTORY }), (values) => {
        const store = createEditorStore(makeTestScene())
        const first = store.getState().document
        for (const v of values) store.getState().edit(withBackground(colour(v)))
        const last = store.getState().document
        const steps = store.getState().undoStack.length
        for (let k = 0; k < steps; k++) store.getState().undo()
        expect(store.getState().document).toBe(first)
        for (let k = 0; k < steps; k++) store.getState().redo()
        expect(store.getState().document).toBe(last)
      }),
    )
  })

  it('[PBT] the undo list never grows past 50 and counts only real changes', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 3 }), { maxLength: 120 }), (values) => {
        const store = createEditorStore(makeTestScene())
        let expected = 0
        let current = store.getState().document.background
        for (const v of values) {
          const next = colour(v)
          if (next !== current) expected++
          current = next
          store.getState().edit(withBackground(next))
        }
        expect(store.getState().undoStack.length).toBe(Math.min(expected, MAX_HISTORY))
      }),
    )
  })
})

describe('editor store: drags', () => {
  it('[PBT] a drag of any length is one undo step', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 0xffffff }), { minLength: 1, maxLength: 30 }), (values) => {
        const store = createEditorStore(makeTestScene())
        const first = store.getState().document
        store.getState().beginGesture()
        for (const v of values) store.getState().edit(withBackground(colour(v)))
        store.getState().endGesture()
        const changed = store.getState().document.background !== first.background
        expect(store.getState().undoStack).toHaveLength(changed ? 1 : 0)
        if (changed) {
          store.getState().undo()
          expect(store.getState().document).toBe(first)
        }
      }),
    )
  })

  it('a drag that ends where it began adds no step', () => {
    const store = createEditorStore(makeTestScene())
    const original = store.getState().document.background
    store.getState().beginGesture()
    store.getState().edit(withBackground('#111111'))
    store.getState().edit(withBackground(original))
    store.getState().endGesture()
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('undo during a drag ends the drag first', () => {
    const store = createEditorStore(makeTestScene())
    const first = store.getState().document
    store.getState().beginGesture()
    store.getState().edit(withBackground('#111111'))
    store.getState().undo()
    expect(store.getState().document).toBe(first)
    expect(store.getState().gestureStart).toBeNull()
  })
})

describe('editor store: view state stays out of history', () => {
  type Op = (s: EditorStoreApi) => void
  const viewOp: fc.Arbitrary<Op> = fc.oneof(
    fc.constantFrom<ToolId>('move', 'freehand').map((t): Op => (s) => s.getState().setTool(t)),
    fc.constantFrom('p1', 'p2', 'p3').map((id): Op => (s) => s.getState().toggleHidden(id)),
    fc.constantFrom<string | null>('p1', 'p2', 'p3', null).map((id): Op => (s) => s.getState().selectPath(id)),
    fc.boolean().map((b): Op => (s) => s.getState().setPlaying(b)),
    fc.constant<Op>((s) => s.getState().selectPause({ pathId: 'p1', index: 0 })),
    fc.constantFrom<SubToolId | null>('addPoint', 'removePoint', 'pausePoint', null).map((id): Op => (s) => s.getState().setSubTool(id)),
    fc.option(fc.nat(5), { nil: null }).map((i): Op => (s) => s.getState().selectPoint(i === null ? null : { pathId: 'p1', index: i })),
    fc.boolean().map((b): Op => (s) => s.getState().setDraft(b ? { points: [{ x: 1, y: 2 }], straight: false } : null)),
    fc.constantFrom<'error' | 'hint'>('error', 'hint').map((k): Op => (s) => s.getState().showToast(k, 'Hello')),
    fc.nat(5).map((id): Op => (s) => s.getState().dismissToast(id)),
  )

  it('[PBT] tools, sub-tools, selection, points, draft, toasts, eye and playing never touch the document or the history', () => {
    fc.assert(
      fc.property(fc.array(viewOp, { maxLength: 40 }), (ops) => {
        const store = createEditorStore(makeTestScene())
        store.getState().edit(withBackground('#111111'))
        const { document, undoStack, redoStack } = store.getState()
        for (const op of ops) op(store)
        const after = store.getState()
        expect(after.document).toBe(document)
        expect(after.undoStack).toBe(undoStack)
        expect(after.redoStack).toBe(redoStack)
      }),
    )
  })

  it('[PBT] pressing the eye twice gives back the same set, and one path never changes another', () => {
    fc.assert(
      fc.property(fc.subarray(['p1', 'p2', 'p3']), fc.constantFrom('p1', 'p2', 'p3'), (start, id) => {
        const store = createEditorStore(makeTestScene())
        for (const s of start) store.getState().toggleHidden(s)
        const before = new Set(store.getState().hiddenPathIds)
        store.getState().toggleHidden(id)
        for (const other of ['p1', 'p2', 'p3'].filter((p) => p !== id)) {
          expect(store.getState().hiddenPathIds.has(other)).toBe(before.has(other))
        }
        expect(store.getState().hiddenPathIds.has(id)).toBe(!before.has(id))
        store.getState().toggleHidden(id)
        expect([...store.getState().hiddenPathIds].sort()).toEqual([...before].sort())
      }),
    )
  })
})

describe('editor store: selection', () => {
  it('choosing a path clears the pause selection', () => {
    const store = createEditorStore(makeTestScene())
    store.getState().selectPause({ pathId: 'p1', index: 0 })
    store.getState().selectPath('p2')
    expect(store.getState().selectedPause).toBeNull()
    expect(store.getState().selectedPathId).toBe('p2')
  })

  it('choosing a pause point selects its path and the first object', () => {
    const store = createEditorStore(makeTestScene())
    store.getState().selectPath('p2')
    store.getState().selectPause({ pathId: 'p1', index: 0 })
    expect(store.getState().selectedPathId).toBe('p1')
    expect(store.getState().selectedPauseObjectId).toBe('a')
  })

  it('finishing a path selects it in the same action', () => {
    const store = createEditorStore(makeTestScene(1))
    const seen: (string | null)[] = []
    store.subscribe((s) => seen.push(s.selectedPathId))
    store.getState().addFinishedPath(makePath({ id: 'new' }))
    expect(seen).toEqual(['new'])
    expect(store.getState().document.paths.map((p) => p.id)).toEqual(['new', 'p1'])
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('a finished path goes on top, the tool becomes Move, and the draft and sub-tool are cleared, in one action', () => {
    const store = createEditorStore(makeTestScene(2))
    store.getState().setTool('freehand')
    store.getState().setDraft({ points: [{ x: 1, y: 1 }], straight: false })
    store.getState().setSubTool('pausePoint')
    const states: string[] = []
    store.subscribe((s) => states.push(`${s.selectedPathId}|${s.tool}|${s.draft === null}|${s.subTool}|${s.document.paths[0].id}`))
    store.getState().addFinishedPath(makePath({ id: 'new' }))
    expect(states).toEqual(['new|move|true|null|new'])
  })

  it('undo of a finished path moves the selection to a path that still exists', () => {
    const store = createEditorStore(makeTestScene(1))
    store.getState().addFinishedPath(makePath({ id: 'new' }))
    store.getState().undo()
    expect(store.getState().selectedPathId).toBe('p1')
  })

  it('redo drops a pause selection that no longer exists', () => {
    const base: Scene = { ...makeTestScene(1), paths: [makePath({ id: 'p1', pauses: [{ at: 0.5, seconds: 1 }] })] }
    const store = createEditorStore(base)
    store.getState().edit((s) => ({ ...s, paths: [makePath({ id: 'p1', pauses: [] })] }))
    store.getState().undo()
    store.getState().selectPause({ pathId: 'p1', index: 0 })
    store.getState().redo()
    expect(store.getState().selectedPause).toBeNull()
  })
})

describe('editor store: sub-tools, points and toasts', () => {
  it('choosing the sub-tool that is on turns it off; a new path or tool turns it off', () => {
    const store = createEditorStore(makeTestScene(2))
    store.getState().setSubTool('addPoint')
    expect(store.getState().subTool).toBe('addPoint')
    store.getState().setSubTool('addPoint')
    expect(store.getState().subTool).toBeNull()
    store.getState().setSubTool('pausePoint')
    store.getState().selectPath('p2')
    expect(store.getState().subTool).toBeNull()
    store.getState().setSubTool('pausePoint')
    store.getState().setTool('freehand')
    expect(store.getState().subTool).toBeNull()
  })

  it('clicking the already selected path keeps its point selection; another path clears it', () => {
    const store = createEditorStore(makeTestScene(2))
    store.getState().selectPath('p1')
    store.getState().selectPoint({ pathId: 'p1', index: 1 })
    store.getState().selectPath('p1')
    expect(store.getState().selectedPoint).toEqual({ pathId: 'p1', index: 1 })
    store.getState().selectPath('p2')
    expect(store.getState().selectedPoint).toBeNull()
  })

  it('undo drops a point selection whose point is gone', () => {
    const curve = { kind: 'curve' as const, closed: false, anchors: [{ p: { x: 0, y: 0 }, smooth: false }, { p: { x: 5, y: 0 }, smooth: false }, { p: { x: 9, y: 0 }, smooth: false }] }
    const two = { kind: 'curve' as const, closed: false, anchors: curve.anchors.slice(0, 2) }
    const base: Scene = { ...makeTestScene(1), paths: [makePath({ id: 'p1', source: two })] }
    const store = createEditorStore(base)
    store.getState().edit((s) => ({ ...s, paths: [makePath({ id: 'p1', source: curve })] }))
    store.getState().selectPoint({ pathId: 'p1', index: 2 })
    store.getState().undo()
    expect(store.getState().selectedPoint).toBeNull()
    store.getState().redo()
    store.getState().selectPoint({ pathId: 'p1', index: 1 })
    store.getState().undo()
    expect(store.getState().selectedPoint).toEqual({ pathId: 'p1', index: 1 })
  })

  it('a new toast replaces the old one, and closing an old id leaves the new toast alone', () => {
    const store = createEditorStore(makeTestScene(1))
    const first = store.getState().showToast('hint', 'one')
    const second = store.getState().showToast('error', 'two')
    expect(store.getState().toast).toEqual({ id: second, kind: 'error', text: 'two' })
    store.getState().dismissToast(first)
    expect(store.getState().toast?.text).toBe('two')
    store.getState().dismissToast(second)
    expect(store.getState().toast).toBeNull()
  })
})
