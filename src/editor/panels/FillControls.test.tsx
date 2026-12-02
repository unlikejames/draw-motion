import { describe, expect, it } from 'vitest'
import { fillOfKind, tidyAngle } from './FillControls'
import { objectPaint } from '../../render/fill'

describe('gradient fills for shapes and text (James, 2 Dec)', () => {
  it('colour to gradient keeps the colour as its start; back keeps the start', () => {
    const g = fillOfKind('#FF0000', 'gradient')
    expect(g).toMatchObject({ kind: 'linear', from: '#FF0000' })
    expect(fillOfKind(g, 'colour')).toBe('#FF0000')
    expect(fillOfKind('#FF0000', 'colour')).toBe('#FF0000')
  })

  it('the angle stays 0 to 345 in steps of 15', () => {
    expect(tidyAngle(400)).toBe(345)
    expect(tidyAngle(-5)).toBe(0)
    expect(tidyAngle(52)).toBe(45)
  })

  it('a gradient paints across the object box centred on 0, 0; a canvas without gradients gets the first colour', () => {
    const calls: number[][] = []
    const ctx = { createLinearGradient: (...a: number[]) => (calls.push(a), { addColorStop() {} }) } as never
    objectPaint(ctx, { kind: 'linear', angle: 90, from: '#000', to: '#fff' }, 200, 100)
    expect(calls[0]?.map((n) => Math.round(n) + 0)).toEqual([-100, 0, 100, 0])
    expect(objectPaint({} as never, { kind: 'linear', angle: 90, from: '#123456', to: '#fff' }, 10, 10)).toBe('#123456')
  })
})
