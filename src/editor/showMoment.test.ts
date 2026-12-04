import { describe, expect, it } from 'vitest'
import type { MotionObject, Scene } from '../render/scene'
import { showMomentFor } from './showMoment'

const obj = (id: string, startAt: number, endAt: number): MotionObject =>
  ({ id, pathId: 'p', kind: 'shape', shape: 'circle', size: 10, fill: '#000', look: { startAt, endAt, enter: 'pop', enterDuration: 0.3 } }) as MotionObject
const scene = (objects: MotionObject[]): Scene => ({ width: 100, height: 100, duration: 10, background: '#fff', paths: [], objects })

describe('clicking a row brings the scene to that object (James, 2026-12-04)', () => {
  it('goes to just after it has arrived when it is not on screen', () => {
    const o = obj('a', 4, 6)
    expect(showMomentFor(scene([o]), [o], 1000)).toBe(4300)
  })
  it('stays where it is when it is on screen already', () => {
    const o = obj('a', 4, 6)
    expect(showMomentFor(scene([o]), [o], 5000)).toBeNull()
  })
  it('takes the first of a path\'s objects', () => {
    const a = obj('a', 6, 8)
    const b = obj('b', 2, 3)
    expect(showMomentFor(scene([a, b]), [a, b], 9000)).toBe(2300)
  })
  it('counts laps of a looping scene', () => {
    const o = obj('a', 4, 6)
    expect(showMomentFor(scene([o]), [o], 15000)).toBeNull()
  })
})
