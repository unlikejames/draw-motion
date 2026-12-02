import { describe, expect, it } from 'vitest'
import { inkBounds } from './drawObject'
import type { Ctx2D } from './drawObject'

// a stand-in context whose letters are 10 wide, 7 above the middle and 3 below
const ctx = {
  font: '',
  textBaseline: 'middle',
  textAlign: 'center',
  save() {},
  restore() {},
  measureText: (t: string) => ({ width: t.length * 10, actualBoundingBoxLeft: (t.length * 10) / 2, actualBoundingBoxRight: (t.length * 10) / 2, actualBoundingBoxAscent: 7, actualBoundingBoxDescent: 3 }),
} as unknown as Ctx2D

describe('ink bounds (no padding)', () => {
  it('a text is exactly its letters', () => {
    expect(inkBounds(ctx, { id: 't', pathId: 'p', kind: 'text', text: 'Text', fontSize: 48, fontWeight: 700, fill: '#000' })).toEqual({ left: -20, right: 20, top: -7, bottom: 3 })
  })

  it('a shape is exactly its size', () => {
    expect(inkBounds(ctx, { id: 's', pathId: 'p', kind: 'shape', shape: 'circle', size: 100, fill: '#000' })).toEqual({ left: -50, right: 50, top: -50, bottom: 50 })
  })

  it('a group is exactly the box round its children', () => {
    const b = inkBounds(ctx, {
      id: 'g',
      pathId: 'p',
      kind: 'group',
      children: [
        { id: 's', pathId: 'p', kind: 'shape', shape: 'square', size: 100, fill: '#000', at: { x: -100, y: 0 } },
        { id: 't', pathId: 'p', kind: 'text', text: 'Hi', fontSize: 48, fontWeight: 700, fill: '#000', at: { x: 100, y: 20 } },
      ],
    })
    expect(b).toEqual({ left: -150, right: 110, top: -50, bottom: 50 })
  })
})
