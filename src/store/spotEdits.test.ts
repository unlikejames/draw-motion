import { describe, expect, it } from 'vitest'
import type { MotionObject, Scene } from '../render/scene'
import { addOnTheSpot, freeObjectIds, groupObjects, keepOnTheSpot, putOnPath, spotPathAt, ungroup } from './spotEdits'
import { removeObject } from './objectEdits'

const line = { id: 'path-1', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], pauses: [], feel: 'steady', motion: { speed: 50, spacing: 20, loop: true, reverse: false, faceDirection: false, smoothness: 0 } } as Scene['paths'][number]
const empty: Scene = { width: 1080, height: 1080, background: '#ffffff', durationSeconds: 5, paths: [line], objects: [] } as unknown as Scene
const square = (id: string, pathId = ''): MotionObject => ({ id, pathId, kind: 'shape', shape: 'square', size: 100, fill: '#000000' })

describe('objects on the spot', () => {
  it('adds an object on its own one-point path, on top of the layer order', () => {
    const s = addOnTheSpot(square('obj-1'), { x: 10, y: 20 }, 'path-2', 'Square')(empty)
    expect(s.paths[0]).toMatchObject({ id: 'path-2', spot: true, name: 'Square', points: [{ x: 10, y: 20 }, { x: 10, y: 20 }] })
    expect(s.objects[0]?.pathId).toBe('path-2')
  })

  it('puts it on a path and drops its spot path', () => {
    const s = addOnTheSpot(square('obj-1'), { x: 10, y: 20 }, 'path-2')(empty)
    const on = putOnPath('obj-1', 'path-1')(s)
    expect(on.objects[0]?.pathId).toBe('path-1')
    expect(on.paths.map((p) => p.id)).toEqual(['path-1'])
  })

  it('never puts an object on a spot path', () => {
    const s = addOnTheSpot(square('obj-1'), { x: 0, y: 0 }, 'path-2')(addOnTheSpot(square('obj-2'), { x: 5, y: 5 }, 'path-3')(empty))
    expect(putOnPath('obj-1', 'path-3')(s)).toBe(s)
  })

  it('keeps an object on the spot and back', () => {
    const s = { ...empty, objects: [square('obj-1', 'path-1')] }
    const kept = keepOnTheSpot('obj-1', { x: 40, y: 0 }, 'path-2')(s)
    expect(kept.objects[0]?.pathId).toBe('path-2')
    expect(kept.paths.find((p) => p.id === 'path-2')?.spot).toBe(true)
    expect(keepOnTheSpot('obj-1', { x: 0, y: 0 }, 'path-3')(kept)).toBe(kept)
  })

  it('removing an object on the spot removes its path too', () => {
    const s = addOnTheSpot(square('obj-1'), { x: 0, y: 0 }, 'path-2')(empty)
    expect(removeObject('obj-1')(s).paths.map((p) => p.id)).toEqual(['path-1'])
  })
})

describe('groups', () => {
  const two = addOnTheSpot(square('obj-2'), { x: 200, y: 100 }, 'path-3')(addOnTheSpot(square('obj-1'), { x: 100, y: 100 }, 'path-2')(empty))
  const centres = new Map([
    ['obj-1', { x: 100, y: 100 }],
    ['obj-2', { x: 200, y: 100 }],
  ])

  it('groups objects round the middle of their centres, keeping where each one is', () => {
    const g = groupObjects(['obj-1', 'obj-2'], centres, 'obj-3', 'path-4', 'Group')(two)
    const group = g.objects.find((o) => o.id === 'obj-3')
    expect(g.objects).toHaveLength(1)
    expect(group?.kind).toBe('group')
    if (group?.kind !== 'group') return
    expect(group.children.map((c) => c.at)).toEqual([{ x: -50, y: 0 }, { x: 50, y: 0 }])
    expect(g.paths.find((p) => p.id === 'path-4')?.points[0]).toEqual({ x: 150, y: 100 })
    // the members' spot paths are gone
    expect(g.paths.map((p) => p.id).sort()).toEqual(['path-1', 'path-4'])
  })

  it('needs two or more objects', () => {
    expect(groupObjects(['obj-1'], centres, 'obj-3', 'path-4', 'Group')(two)).toBe(two)
  })

  it('ungroups back to the same places', () => {
    const g = groupObjects(['obj-1', 'obj-2'], centres, 'obj-3', 'path-4', 'Group')(two)
    const u = ungroup('obj-3', { x: 150, y: 100 }, ['path-5', 'path-6'])(g)
    expect(u.objects.map((o) => o.id).sort()).toEqual(['obj-1', 'obj-2'])
    const at = (id: string) => u.paths.find((p) => p.id === u.objects.find((o) => o.id === id)?.pathId)?.points[0]
    expect(at('obj-1')).toEqual({ x: 100, y: 100 })
    expect(at('obj-2')).toEqual({ x: 200, y: 100 })
    expect(u.objects.every((o) => !('at' in o))).toBe(true)
  })

  it('new ids skip a group’s children', () => {
    const g = groupObjects(['obj-1', 'obj-2'], centres, 'obj-3', 'path-4', 'Group')(two)
    expect(freeObjectIds(g, 1)).toEqual(['obj-4'])
  })

  it('a spot path is a still point', () => {
    expect(spotPathAt('p', { x: 1, y: 2 }).points).toEqual([{ x: 1, y: 2 }, { x: 1, y: 2 }])
  })
})
