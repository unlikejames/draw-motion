import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import type { Scene } from '../../render/scene'
import { createEditorStore } from '../../store/editorStore'
import { pathFromCurve } from './newPath'
import { squareCurve } from './testShapes'
import { MIN_PATH_SIZE, localBounds, rotatePath, stretchPathFrom } from './transformPath'
import type { BoxSide } from './transformPath'
import { edgeAt, moveBox } from './hitTest'

const square = { ...pathFromCurve('sq', squareCurve({ x: 400, y: 400 }, 200).anchors, true), pauses: [{ at: 0.3, seconds: 1 }] }
const scene: Scene = { width: 1000, height: 1000, background: '#fff', paths: [square], objects: [{ id: 'o', pathId: 'sq', kind: 'image', imageId: 'i', width: 100, height: 50 }] }

describe('stretching a path from an edge line (James, 2026-11-25)', () => {
  it('only the path stretches: objects keep their size and shape; the pause fractions stay', () => {
    const next = stretchPathFrom(square, { x: 100, y: 0 }, 'right')(scene)
    expect(next.objects).toBe(scene.objects)
    expect(next.paths[0].pauses).toEqual(square.pauses)
    expect(next.paths[0].source?.kind === 'curve' && next.paths[0].source.anchors.map((a) => a.p)).toEqual([
      { x: 300, y: 300 },
      { x: 600, y: 300 },
      { x: 600, y: 500 },
      { x: 300, y: 500 },
    ])
  })

  it('never stretches below the smallest size, and a flat side does not stretch', () => {
    const thin = stretchPathFrom(square, { x: -1000, y: 0 }, 'right')(scene)
    const b = localBounds(thin.paths[0].points, 0)
    expect(b && b.right - b.left).toBeCloseTo(MIN_PATH_SIZE, 9)
    const line = { ...pathFromCurve('ln', [{ p: { x: 0, y: 100 }, smooth: false }, { p: { x: 500, y: 100 }, smooth: false }], false) }
    const s: Scene = { ...scene, paths: [line] }
    expect(stretchPathFrom(line, { x: 0, y: 200 }, 'bottom')(s)).toBe(s)
  })

  it('each drag is one undo step', () => {
    const store = createEditorStore(scene)
    store.getState().beginGesture()
    for (let k = 1; k <= 5; k++) store.getState().edit(stretchPathFrom(square, { x: 0, y: -k * 10 }, 'top'))
    store.getState().endGesture()
    expect(store.getState().undoStack).toHaveLength(1)
    store.getState().undo()
    expect(store.getState().document).toBe(scene)
  })

  it('the edge line under the pointer, with slack either side; not past the ends of the line', () => {
    const box = moveBox(square, 1)
    if (!box) throw new Error('no box')
    expect(edgeAt(box, { x: box.hw + 5, y: 0 }, 8)).toBe('right')
    expect(edgeAt(box, { x: -box.hw + 5, y: 10 }, 8)).toBe('left')
    expect(edgeAt(box, { x: 0, y: -box.hh - 7 }, 8)).toBe('top')
    expect(edgeAt(box, { x: 30, y: box.hh }, 8)).toBe('bottom')
    expect(edgeAt(box, { x: 0, y: 0 }, 8)).toBeNull()
    expect(edgeAt(box, { x: box.hw, y: box.hh + 20 }, 8)).toBeNull()
  })

  it('[PBT] on a turned path the opposite edge stays fixed, and the stretched side grows by the drag along it', () => {
    const sides: BoxSide[] = ['left', 'right', 'top', 'bottom']
    fc.assert(
      fc.property(fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }), fc.constantFrom(...sides), fc.double({ min: -80, max: 300, noNaN: true }), (angle, side, amount) => {
        const turned = rotatePath(square, { x: 400, y: 400 }, angle)
        const s: Scene = { ...scene, paths: [turned] }
        // the drag along the side's outward direction, in scene coordinates
        const out = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } }[side]
        const d = { x: (out.x * Math.cos(angle) - out.y * Math.sin(angle)) * amount, y: (out.x * Math.sin(angle) + out.y * Math.cos(angle)) * amount }
        const before = localBounds(turned.points, angle)
        const after = localBounds(stretchPathFrom(turned, d, side)(s).paths[0].points, angle)
        if (!before || !after) throw new Error('no box')
        const fixed = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' } as const
        expect(after[fixed[side]]).toBeCloseTo(before[fixed[side]], 6)
        const horizontal = side === 'left' || side === 'right'
        const size = (b: typeof before) => (horizontal ? b.right - b.left : b.bottom - b.top)
        expect(size(after)).toBeCloseTo(Math.max(MIN_PATH_SIZE, 200 + amount), 6)
        // the other axis does not change
        const other = (b: typeof before) => (horizontal ? b.bottom - b.top : b.right - b.left)
        expect(other(after)).toBeCloseTo(200, 6)
      }),
    )
  })
})
