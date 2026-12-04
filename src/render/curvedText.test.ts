import { describe, expect, it } from 'vitest'
import { preparePath } from '../engine'
import { drawObject, nearestFraction } from './drawObject'
import { readsBackwards } from './renderScene'
import type { MotionObject } from './scene'
import { callsNamed, createFakeCtx } from './testCtx'

const images = { get: () => undefined } as never
const text = (curve: boolean): MotionObject => ({ id: 't', pathId: 'p', kind: 'text', text: 'Hello', fontSize: 40, fontWeight: 700, fill: '#000', curve })

describe('curve along the path (James, 2026-12-04)', () => {
  const straight = preparePath([{ x: 0, y: 100 }, { x: 1000, y: 100 }])

  it('finds where a point sits along the path', () => {
    expect(nearestFraction(straight, 250, 140)).toBeCloseTo(0.25)
  })

  it('draws each letter on its own, along the line', () => {
    const { ctx, calls } = createFakeCtx()
    drawObject(ctx, text(true), { x: 500, y: 100, angle: 0 }, images, true, undefined, undefined, undefined, { prepared: straight, reversed: false })
    const letters = callsNamed(calls, 'fillText').map((c) => c[1])
    expect(letters).toEqual(['H', 'e', 'l', 'l', 'o'])
    const xs = callsNamed(calls, 'translate').map((c) => c[1] as number)
    expect(xs).toEqual([...xs].sort((a, b) => a - b))
  })

  it('lays the letters the other way on a path drawn right to left', () => {
    const { ctx, calls } = createFakeCtx()
    drawObject(ctx, text(true), { x: 500, y: 100, angle: 0 }, images, true, undefined, undefined, undefined, { prepared: preparePath([{ x: 1000, y: 100 }, { x: 0, y: 100 }]), reversed: true })
    const xs = callsNamed(calls, 'translate').map((c) => c[1] as number)
    expect(xs).toEqual([...xs].sort((a, b) => a - b))
    expect(readsBackwards({ points: [{ x: 1000, y: 0 }, { x: 0, y: 0 }] } as never)).toBe(true)
  })

  it('stays one block when the switch is off', () => {
    const { ctx, calls } = createFakeCtx()
    drawObject(ctx, text(false), { x: 500, y: 100, angle: 0 }, images, true, undefined, undefined, undefined, { prepared: straight, reversed: false })
    expect(callsNamed(calls, 'fillText').map((c) => c[1])).toEqual(['Hello'])
  })
})
