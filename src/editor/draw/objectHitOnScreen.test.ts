import { describe, expect, it } from 'vitest'
import type { Path } from '../../engine'
import type { MotionObject, Scene } from '../../render/scene'
import { objectAt } from './objectHit'

const spot = (id: string, x: number, y: number): Path => ({ id, points: [{ x, y }, { x, y }], pauses: [], feel: 'steady', motion: { speed: 50, spacing: 0, loop: false, reverse: false, faceDirection: false, smoothness: 0 }, spot: true })
const box = (id: string, pathId: string, startAt: number, endAt: number): MotionObject =>
  ({ id, pathId, kind: 'shape', shape: 'square', size: 100, fill: '#000', look: { startAt, endAt } }) as MotionObject

describe('a click picks only what the scene shows at that moment (James, 2026-12-04)', () => {
  // two squares in the same place: A is on screen 0-2 s, B 2-4 s; B's path draws on top
  const scene: Scene = { width: 400, height: 400, duration: 4, background: '#fff', paths: [spot('pb', 200, 200), spot('pa', 200, 200)], objects: [box('b', 'pb', 2, 4), box('a', 'pa', 0, 2)] }
  const none = new Set<string>()
  it('picks the one on screen, even when another sits on top of it', () => {
    expect(objectAt(scene, 1000, { x: 200, y: 200 }, none)?.objectId).toBe('a')
    expect(objectAt(scene, 3000, { x: 200, y: 200 }, none)?.objectId).toBe('b')
  })
  it('picks nothing where nothing is on screen', () => {
    const later: Scene = { ...scene, duration: 6 }
    expect(objectAt(later, 5000, { x: 200, y: 200 }, none)).toBeNull()
  })
})
