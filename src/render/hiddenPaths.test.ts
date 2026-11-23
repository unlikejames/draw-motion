import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { makePath, pathArb } from '../engine/testHelpers'
import { ImageStore } from './imageStore'
import { renderScene } from './renderScene'
import type { Scene } from './scene'
import type { Call } from './testCtx'
import { callsNamed, createFakeCtx } from './testCtx'

const images = new ImageStore()
/** The three calls every render starts with: transform, background colour, background fill. */
const SETUP = 3

function callsOf(scene: Scene, t: number, showPaths: boolean, hidden?: ReadonlySet<string>, scale = 1): Call[] {
  const { ctx, calls } = createFakeCtx()
  renderScene(ctx, scene, t, { scale, showPaths, images, hiddenPathIds: hidden })
  return calls
}

/** A scene with up to 4 random paths (ids p0..p3) and one shape on each. */
const sceneArb: fc.Arbitrary<Scene> = fc.array(pathArb, { minLength: 1, maxLength: 4 }).map((paths) => {
  const withIds = paths.map((p, k) => ({ ...p, id: `p${k}` }))
  return {
    width: 1080,
    height: 1920,
    background: '#EFE9E1',
    paths: withIds,
    objects: withIds.map((p, k) => ({ id: `o${k}`, pathId: p.id, kind: 'shape' as const, shape: 'circle' as const, size: 80, fill: '#6366F1' })),
  }
})

const hiddenArb = fc.subarray(['p0', 'p1', 'p2', 'p3'])
const timeArb = fc.integer({ min: 0, max: 20000 })

describe('hidden paths', () => {
  it('a hidden path draws no line, but its object is still drawn', () => {
    const scene: Scene = {
      width: 1080,
      height: 1920,
      background: '#EFE9E1',
      paths: [makePath({ id: 'p0' })],
      objects: [{ id: 'o0', pathId: 'p0', kind: 'shape', shape: 'circle', size: 80, fill: '#6366F1' }],
    }
    const hidden = callsOf(scene, 500, true, new Set(['p0']))
    expect(callsNamed(hidden, 'lineTo')).toHaveLength(0)
    expect(callsNamed(hidden, 'stroke')).toHaveLength(0)
    expect(callsNamed(hidden, 'arc')).toHaveLength(1)
    expect(callsNamed(callsOf(scene, 500, true), 'lineTo')).toHaveLength(1)
  })

  it('[PBT] hiding every path gives exactly the export picture', () => {
    fc.assert(
      fc.property(sceneArb, timeArb, (scene, t) => {
        const all = new Set(scene.paths.map((p) => p.id))
        expect(callsOf(scene, t, true, all)).toEqual(callsOf(scene, t, false))
      }),
    )
  })

  it('[PBT] for any hidden set, the object draw calls are the same as with nothing hidden', () => {
    fc.assert(
      fc.property(sceneArb, hiddenArb, timeArb, (scene, hiddenList, t) => {
        const objectCalls = callsOf(scene, t, false).slice(SETUP)
        const withHidden = callsOf(scene, t, true, new Set(hiddenList))
        const withoutHidden = callsOf(scene, t, true)
        expect(withHidden.slice(withHidden.length - objectCalls.length)).toEqual(objectCalls)
        expect(withoutHidden.slice(withoutHidden.length - objectCalls.length)).toEqual(objectCalls)
      }),
    )
  })

  it('[PBT] only the visible paths get a guide', () => {
    fc.assert(
      fc.property(sceneArb, hiddenArb, timeArb, (scene, hiddenList, t) => {
        const hidden = new Set(hiddenList)
        const objectCount = callsOf(scene, t, false).length - SETUP
        const middle = (calls: Call[]) => calls.slice(SETUP, calls.length - objectCount)
        const visibleOnly: Scene = { ...scene, paths: scene.paths.filter((p) => !hidden.has(p.id)), objects: [] }
        expect(middle(callsOf(scene, t, true, hidden))).toEqual(callsOf(visibleOnly, t, true).slice(SETUP))
      }),
    )
  })

  it('[PBT] the exported picture does not depend on the hidden set', () => {
    fc.assert(
      fc.property(sceneArb, hiddenArb, timeArb, (scene, hiddenList, t) => {
        expect(callsOf(scene, t, false, new Set(hiddenList))).toEqual(callsOf(scene, t, false))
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

  it('[PBT] the guide never draws text, at any preview size', () => {
    fc.assert(
      fc.property(sceneArb, fc.double({ min: 0.1, max: 1, noNaN: true }), (scene, scale) => {
        expect(callsNamed(callsOf(scene, 0, true, undefined, scale), 'fillText')).toHaveLength(0)
      }),
    )
  })
})
