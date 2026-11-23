import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { makePath, pathArb } from '../engine/testHelpers'
import { ImageStore } from './imageStore'
import { renderScene } from './renderScene'
import { withoutHidden } from './scene'
import type { Scene } from './scene'
import type { Call } from './testCtx'
import { callsNamed, createFakeCtx } from './testCtx'

const images = new ImageStore()

function callsOf(scene: Scene, t: number, showPaths: boolean, hidden?: ReadonlySet<string>, scale = 1): Call[] {
  const { ctx, calls } = createFakeCtx()
  renderScene(ctx, scene, t, { scale, showPaths, images, hiddenPathIds: hidden })
  return calls
}

/** A scene with up to 4 random paths (ids p0..p3) and one or two shapes on each. */
const sceneArb: fc.Arbitrary<Scene> = fc.array(pathArb, { minLength: 1, maxLength: 4 }).map((paths) => {
  const withIds = paths.map((p, k) => ({ ...p, id: `p${k}` }))
  return {
    width: 1080,
    height: 1920,
    background: '#EFE9E1',
    paths: withIds,
    objects: withIds.flatMap((p, k) => [
      { id: `o${k}`, pathId: p.id, kind: 'shape' as const, shape: 'circle' as const, size: 80, fill: '#6366F1' },
      { id: `s${k}`, pathId: p.id, kind: 'shape' as const, shape: 'star' as const, size: 60, fill: '#F97316' },
    ]),
  }
})

const hiddenArb = fc.subarray(['p0', 'p1', 'p2', 'p3'])
const timeArb = fc.integer({ min: 0, max: 20000 })

describe('a hidden layer draws nothing at all', () => {
  it('no line, no pause marker and no object for a hidden path; the other path is untouched', () => {
    const scene: Scene = {
      width: 1080,
      height: 1920,
      background: '#EFE9E1',
      paths: [makePath({ id: 'p0', pauses: [{ at: 0.5, seconds: 1 }] }), makePath({ id: 'p1' })],
      objects: [
        { id: 'o0', pathId: 'p0', kind: 'shape', shape: 'circle', size: 80, fill: '#6366F1' },
        { id: 'o1', pathId: 'p1', kind: 'shape', shape: 'circle', size: 80, fill: '#6366F1' },
      ],
    }
    const hidden = callsOf(scene, 500, true, new Set(['p0']))
    expect(callsNamed(hidden, 'arc').length).toBeGreaterThan(0)
    // everything drawn equals drawing the scene that only has p1
    const onlyP1: Scene = { ...scene, paths: [scene.paths[1] as Scene['paths'][number]], objects: [scene.objects[1] as Scene['objects'][number]] }
    expect(hidden).toEqual(callsOf(onlyP1, 500, true))
  })

  it('hiding every path leaves just the background', () => {
    const scene: Scene = {
      width: 1080,
      height: 1920,
      background: '#EFE9E1',
      paths: [makePath({ id: 'p0' })],
      objects: [{ id: 'o0', pathId: 'p0', kind: 'shape', shape: 'circle', size: 80, fill: '#6366F1' }],
    }
    const calls = callsOf(scene, 100, true, new Set(['p0']))
    expect(calls.map((c) => c[0])).toEqual(['setTransform', 'set:fillStyle', 'fillRect'])
  })

  it('[PBT] hiding every path draws only the background, at any time and any preview size', () => {
    fc.assert(
      fc.property(sceneArb, timeArb, fc.double({ min: 0.1, max: 1, noNaN: true }), fc.boolean(), (scene, t, scale, showPaths) => {
        const all = new Set(scene.paths.map((p) => p.id))
        const calls = callsOf(scene, t, showPaths, all, scale)
        expect(calls.map((c) => c[0])).toEqual(['setTransform', 'set:fillStyle', 'fillRect'])
      }),
    )
  })

  it('[PBT] for any hidden set, the picture equals the picture of the scene without those layers', () => {
    fc.assert(
      fc.property(sceneArb, hiddenArb, timeArb, fc.boolean(), (scene, hiddenList, t, showPaths) => {
        const hidden = new Set(hiddenList)
        expect(callsOf(scene, t, showPaths, hidden)).toEqual(callsOf(withoutHidden(scene, hidden), t, showPaths))
      }),
    )
  })

  it('[PBT] the export picture (no path lines) leaves hidden layers out too, and keeps the rest exactly where it was', () => {
    fc.assert(
      fc.property(sceneArb, hiddenArb, timeArb, (scene, hiddenList, t) => {
        const hidden = new Set(hiddenList)
        const exported = callsOf(scene, t, false, hidden)
        expect(exported).toEqual(callsOf(withoutHidden(scene, hidden), t, false))
        // the shapes of a hidden path are not drawn: the visible ones are (2 per visible path, each moves once)
        const visible = scene.paths.filter((p) => !hidden.has(p.id)).length
        expect(callsNamed(exported, 'translate')).toHaveLength(visible * 2)
      }),
    )
  })

  it('[PBT] showing a layer again brings back exactly the picture it had before it was hidden', () => {
    fc.assert(
      fc.property(sceneArb, hiddenArb, timeArb, (scene, hiddenList, t) => {
        const before = callsOf(scene, t, true)
        const hiddenOnce = new Set(hiddenList)
        callsOf(scene, t, true, hiddenOnce)
        expect(callsOf(scene, t, true, new Set())).toEqual(before)
      }),
    )
  })

  it('[PBT] the order the hidden ids are given in does not matter', () => {
    fc.assert(
      fc.property(sceneArb, hiddenArb, timeArb, (scene, hiddenList, t) => {
        const reversed = [...hiddenList].reverse()
        expect(callsOf(scene, t, true, new Set(hiddenList))).toEqual(callsOf(scene, t, true, new Set(reversed)))
      }),
    )
  })
})

describe('withoutHidden', () => {
  it('returns the same scene when nothing is hidden', () => {
    const scene: Scene = { width: 10, height: 10, background: '#fff', paths: [makePath({ id: 'a' })], objects: [] }
    expect(withoutHidden(scene, undefined)).toBe(scene)
    expect(withoutHidden(scene, new Set())).toBe(scene)
  })

  it('[PBT] drops exactly the hidden paths and their objects, keeps the order of the rest, and never changes its input', () => {
    fc.assert(
      fc.property(sceneArb, hiddenArb, (scene, hiddenList) => {
        const hidden = new Set(hiddenList)
        const before = JSON.stringify(scene)
        const kept = withoutHidden(scene, hidden)
        expect(JSON.stringify(scene)).toBe(before)
        expect(kept.paths.map((p) => p.id)).toEqual(scene.paths.map((p) => p.id).filter((id) => !hidden.has(id)))
        expect(kept.objects.map((o) => o.id)).toEqual(scene.objects.filter((o) => !hidden.has(o.pathId)).map((o) => o.id))
        for (const o of kept.objects) expect(kept.paths.some((p) => p.id === o.pathId)).toBe(true)
      }),
    )
  })
})
