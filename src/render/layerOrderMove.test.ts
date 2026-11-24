import { describe, expect, it } from 'vitest'
import { makePath } from '../engine/testHelpers'
import { movePath } from '../store/documentEdits'
import { ImageStore } from './imageStore'
import { renderScene } from './renderScene'
import type { Scene } from './scene'
import { callsNamed, createFakeCtx } from './testCtx'

// Rows top to bottom: a, b, c. Each path sits on its own height and has its own colour.
const rows = ['a', 'b', 'c']
const colour = (id: string) => ({ a: '#aa0001', b: '#bb0002', c: '#cc0003' })[id] ?? '#000000'

const scene: Scene = {
  width: 1080,
  height: 1920,
  background: '#EFE9E1',
  paths: rows.map((id, k) => makePath({ id, points: [{ x: 0, y: 100 * (k + 1) }, { x: 800, y: 100 * (k + 1) }] })),
  objects: rows.map((id) => ({ id: `o-${id}`, pathId: id, kind: 'shape' as const, shape: 'circle' as const, size: 80, fill: colour(id) })),
}

const base = { scale: 1, images: new ImageStore() }

function objectOrder(s: Scene, showPaths: boolean): string[] {
  const { ctx, calls } = createFakeCtx()
  renderScene(ctx, s, 0, { ...base, showPaths })
  const fills = callsNamed(calls, 'set:fillStyle').map((c) => String(c[1]))
  return rows.map((id) => colour(id)).filter((c) => fills.includes(c)).sort((x, y) => fills.indexOf(x) - fills.indexOf(y))
}

function lineOrder(s: Scene): number[] {
  const { ctx, calls } = createFakeCtx()
  renderScene(ctx, s, 0, { ...base, showPaths: true })
  return callsNamed(calls, 'moveTo').map((c) => Number(c[2]))
}

describe('dragging a row in the Motion Stack changes what is drawn on top', () => {
  it('draws the bottom row first and the top row last (top of the stack on top)', () => {
    expect(objectOrder(scene, false)).toEqual([colour('c'), colour('b'), colour('a')])
  })

  it('after dragging the top row to the bottom, its objects draw first (underneath)', () => {
    const moved = movePath('a', 2)({ ...scene }) as Scene
    expect(moved.paths.map((p) => p.id)).toEqual(['b', 'c', 'a'])
    expect(objectOrder(moved, false)).toEqual([colour('a'), colour('c'), colour('b')])
  })

  it('after dragging the bottom row to the top, its objects draw last (on top)', () => {
    const moved = movePath('c', 0)({ ...scene }) as Scene
    expect(objectOrder(moved, false)).toEqual([colour('b'), colour('a'), colour('c')])
  })

  it('the path lines follow the same order in the preview', () => {
    expect(lineOrder(scene)).toEqual([300, 200, 100])
    const moved = movePath('a', 2)({ ...scene }) as Scene
    expect(lineOrder(moved)).toEqual([100, 300, 200])
  })

  it('the export (no lines) uses the same order as the preview objects', () => {
    const moved = movePath('b', 0)({ ...scene }) as Scene
    expect(objectOrder(moved, false)).toEqual(objectOrder(moved, true))
  })
})
