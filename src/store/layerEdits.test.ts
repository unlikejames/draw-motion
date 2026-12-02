import { describe, expect, it } from 'vitest'
import type { MotionObject, Scene } from '../render/scene'
import { moveInTrain } from './objectEdits'
import { addOnTheSpot, groupObjects, updateChild } from './spotEdits'
import { hasMotion } from '../editor/playback'

const sq = (id: string, pathId = 'p'): MotionObject => ({ id, pathId, kind: 'shape', shape: 'square', size: 50, fill: '#000000' })
const base = { width: 100, height: 100, background: '#fff', durationSeconds: 3 } as unknown as Scene

describe('Layers list edits', () => {
  it('moves an object above or below another on the same path', () => {
    const scene = { ...base, paths: [], objects: [sq('a'), sq('b'), sq('c')] } as Scene
    expect(moveInTrain('a', 'c', true)(scene).objects.map((o) => o.id)).toEqual(['b', 'c', 'a'])
    expect(moveInTrain('c', 'a', false)(scene).objects.map((o) => o.id)).toEqual(['c', 'a', 'b'])
    expect(moveInTrain('a', 'zz', true)(scene)).toBe(scene)
  })
})

describe('inside a group', () => {
  const two = addOnTheSpot(sq('b', ''), { x: 60, y: 50 }, 's2')(addOnTheSpot(sq('a', ''), { x: 40, y: 50 }, 's1')({ ...base, paths: [], objects: [] } as Scene))
  const g = groupObjects(['a', 'b'], new Map([['a', { x: 40, y: 50 }], ['b', { x: 60, y: 50 }]]), 'g', 'gp', 'Group')(two)

  it('changes one child and leaves the rest', () => {
    const next = updateChild('g', 'a', { fill: '#ff0000', spot: { kind: 'spin' } })(g)
    const group = next.objects[0]
    expect(group?.kind).toBe('group')
    if (group?.kind !== 'group') return
    expect(group.children.map((c) => (c.kind === 'shape' ? c.fill : ''))).toEqual(['#ff0000', '#000000'])
    expect(group.children[0]?.spot?.kind).toBe('spin')
    expect(updateChild('g', 'nope', { fill: '#fff' })(g)).toBe(g)
  })

  it('a still group plays only once a child loops', () => {
    expect(hasMotion(g)).toBe(false)
    expect(hasMotion(updateChild('g', 'b', { spot: { kind: 'bob' } })(g))).toBe(true)
  })
})
