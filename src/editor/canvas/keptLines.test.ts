import { describe, expect, it } from 'vitest'
import type { Scene } from '../../render/scene'
import { createEditorStore } from '../../store/editorStore'
import { withKeptLines } from './PreviewCanvas'

const scene = (ids: string[]): Scene => ({
  width: 100,
  height: 100,
  background: '#fff',
  objects: [],
  paths: ids.map((id) => ({ id, points: [{ x: 0, y: 0 }, { x: 10, y: 10 }], pauses: [], feel: 'steady', motion: { speed: 50, spacing: 0, loop: false, reverse: false, faceDirection: false, smoothness: 0 } })),
})

describe('Lines off, one line kept by its own switch (James, 2026-12-04)', () => {
  it('shows only the kept paths\' lines', () => {
    const out = withKeptLines(scene(['a', 'b']), new Set(['b']))
    expect(out.paths.map((p) => p.showLine)).toEqual([false, true])
  })
  it('a path is kept and let go; turning Lines on or off again starts clean', () => {
    const store = createEditorStore(scene(['a']))
    store.getState().setLinesHidden(true)
    store.getState().keepLine('a', true)
    expect(store.getState().linesKept.has('a')).toBe(true)
    store.getState().keepLine('a', false)
    expect(store.getState().linesKept.size).toBe(0)
    store.getState().keepLine('a', true)
    store.getState().setLinesHidden(false)
    expect(store.getState().linesKept.size).toBe(0)
  })
})
