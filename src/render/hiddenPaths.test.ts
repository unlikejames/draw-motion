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
/** What every render starts with (transform, background colour, background fill, then the scene clip) and ends with (restore). */
const START = ['setTransform', 'set:fillStyle', 'fillRect', 'save', 'beginPath', 'rect', 'clip']
const BACKGROUND_ONLY = [...START, 'restore']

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
    expect(calls.map((c) => c[0])).toEqual(BACKGROUND_ONLY)
  })

  it('[PBT] hiding every path draws only the background, at any time and any preview size', () => {
    fc.assert(
      fc.property(sceneArb, timeArb, fc.double({ min: 0.1, max: 1, noNaN: true }), fc.boolean(), (scene, t, scale, showPaths) => {
        const all = new Set(scene.paths.map((p) => p.id))
        const calls = callsOf(scene, t, showPaths, all, scale)
        expect(calls.map((c) => c[0])).toEqual(BACKGROUND_ONLY)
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

/** What one path (its line, markers and objects) draws on its own, without the set-up calls every render starts with. */
function layerCalls(scene: Scene, pathId: string, t: number, focusPathId?: string): Call[] {
  const only: Scene = { ...scene, paths: scene.paths.filter((p) => p.id === pathId), objects: scene.objects.filter((o) => o.pathId === pathId) }
  const { ctx, calls } = createFakeCtx()
  renderScene(ctx, only, t, { scale: 1, showPaths: true, images, focusPathId })
  return calls.slice(START.length, -1)
}

const SETUP_CALLS = START.length

/**
 * The whole picture while editing (James, 2026-11-27; replaces "every line on top"): the lines of the paths not raised,
 * bottom row first; every layer's objects; the raised path's line (here the one being drawn); then every pause marker.
 */
function editingPicture(scene: Scene, t: number, focusPathId?: string): Call[] {
  const rows = [...scene.paths].reverse()
  const shown = rows.filter((p) => p.showLine !== false)
  const objectsOf = (id: string) => layerCalls({ ...scene, paths: scene.paths.map((p) => (p.id === id ? { ...p, showLine: false } : p)) }, id, t, focusPathId)
  const lineOf = (id: string) => layerCalls({ ...scene, objects: [], paths: scene.paths.map((p) => ({ ...p, pauses: [] })) }, id, t, focusPathId)
  const markersOf = (id: string) => layerCalls({ ...scene, objects: [] }, id, t, focusPathId).slice(lineOf(id).length)
  // each layer: its own line (unless it is the focus path's), then its objects (James, 3 Dec)
  return [
    ...rows.flatMap((p) => [...(p.showLine !== false && p.id !== focusPathId ? lineOf(p.id) : []), ...objectsOf(p.id)]),
    ...shown.filter((p) => p.id === focusPathId).flatMap((p) => lineOf(p.id)),
    ...shown.flatMap((p) => markersOf(p.id)),
  ]
}

describe('Show line (one path)', () => {
  const withLineOff = (scene: Scene, id: string): Scene => ({ ...scene, paths: scene.paths.map((p) => (p.id === id ? { ...p, showLine: false } : p)) })

  it('hides only that path\'s line and pause markers; its objects are still drawn', () => {
    const scene: Scene = {
      width: 1080,
      height: 1920,
      background: '#EFE9E1',
      paths: [makePath({ id: 'p0', pauses: [{ at: 0.5, seconds: 1 }] })],
      objects: [{ id: 'o0', pathId: 'p0', kind: 'shape', shape: 'circle', size: 80, fill: '#6366F1' }],
    }
    const off = callsOf(withLineOff(scene, 'p0'), 300, true)
    expect(callsNamed(off, 'lineTo')).toHaveLength(0)
    expect(callsNamed(off, 'translate')).toHaveLength(1)
    expect(callsNamed(callsOf(scene, 300, true), 'lineTo').length).toBeGreaterThan(0)
  })

  it('[PBT] turning Show line off on one path never changes what is drawn for the other paths, or any object pose', () => {
    fc.assert(
      fc.property(sceneArb, fc.integer({ min: 0, max: 3 }), timeArb, (scene, which, t) => {
        const target = scene.paths[which % scene.paths.length]?.id as string
        const off = withLineOff(scene, target)
        // the whole picture: bottom row first, each layer's line under its own objects, then the focus line and markers on top
        const expected = editingPicture(off, t)
        const calls = callsOf(off, t, true)
        expect(calls.slice(SETUP_CALLS, -1)).toEqual(expected)
        // every other layer is exactly what it was with the line on
        for (const p of scene.paths.filter((x) => x.id !== target)) expect(layerCalls(off, p.id, t)).toEqual(layerCalls(scene, p.id, t))
        // object poses: the same translate and rotate calls with the line on or off
        const poses = (c: Call[]) => c.filter((x) => x[0] === 'translate' || x[0] === 'rotate')
        expect(poses(calls)).toEqual(poses(callsOf(scene, t, true)))
      }),
    )
  })

  it('[PBT] the exported picture never has a line, whatever Show line says', () => {
    fc.assert(
      fc.property(sceneArb, timeArb, (scene, t) => {
        const allOff: Scene = { ...scene, paths: scene.paths.map((p) => ({ ...p, showLine: false })) }
        expect(callsOf(allOff, t, false)).toEqual(callsOf(scene, t, false))
      }),
    )
  })

  it('[PBT] Show line off wins over the drawing fade: nothing is drawn for that path\'s line', () => {
    fc.assert(
      fc.property(sceneArb, timeArb, (scene, t) => {
        const target = scene.paths[0]?.id as string
        const off = withLineOff(scene, target)
        const { ctx, calls } = createFakeCtx()
        renderScene(ctx, off, t, { scale: 1, showPaths: true, images, focusPathId: target })
        expect(calls.slice(SETUP_CALLS, -1)).toEqual(editingPicture(off, t, target))
      }),
    )
  })
})

/** The opacity in force at each call, following save and restore like a real canvas. */
function alphaAtEachCall(calls: Call[]): number[] {
  const stack: number[] = []
  let alpha = 1
  return calls.map((c) => {
    if (c[0] === 'save') stack.push(alpha)
    if (c[0] === 'restore') alpha = stack.pop() ?? 1
    if (c[0] === 'set:globalAlpha') alpha = Number(c[1])
    return alpha
  })
}

describe('drawing fade (focus path)', () => {
  const threePaths = (): Scene => ({
    width: 1080,
    height: 1920,
    background: '#EFE9E1',
    paths: ['p0', 'p1', 'p2'].map((id) => makePath({ id, points: [{ x: 0, y: 0 }, { x: 800, y: 0 }], pauses: [{ at: 0.5, seconds: 1 }] })),
    objects: ['p0', 'p1', 'p2'].map((id) => ({ id: `o-${id}`, pathId: id, kind: 'shape' as const, shape: 'circle' as const, size: 80, fill: '#6366F1' })),
  })

  it('draws the other lines and markers at 20% and the focused path at 100%', () => {
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, threePaths(), 0, { scale: 1, showPaths: true, images, focusPathId: 'p1' })
    const alphas = alphaAtEachCall(calls)
    const strokesWithAlpha = calls.map((c, k) => ({ c, a: alphas[k] })).filter((x) => x.c[0] === 'stroke')
    // 3 paths x (the line, the marker rim) = 6 strokes; 2 belong to the focused path
    expect(strokesWithAlpha).toHaveLength(6)
    expect(strokesWithAlpha.filter((x) => x.a === 0.2)).toHaveLength(4)
    expect(strokesWithAlpha.filter((x) => x.a === 1)).toHaveLength(2)
  })

  it('never fades objects', () => {
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, threePaths(), 0, { scale: 1, showPaths: true, images, focusPathId: 'p1' })
    const alphas = alphaAtEachCall(calls)
    calls.forEach((c, k) => {
      if (c[0] === 'translate') expect(alphas[k]).toBe(1)
    })
  })

  it('[PBT] with a focus path the object calls are identical to the unfaded picture, and with none set nothing changes', () => {
    fc.assert(
      fc.property(sceneArb, fc.integer({ min: 0, max: 3 }), timeArb, (scene, which, t) => {
        const focus = scene.paths[which % scene.paths.length]?.id as string
        const objectCalls = (c: Call[]) => c.filter((x) => ['translate', 'rotate', 'scale', 'drawImage', 'fillText'].includes(x[0]))
        expect(objectCalls(callsOf(scene, t, true))).toEqual(objectCalls((() => {
          const { ctx, calls } = createFakeCtx()
          renderScene(ctx, scene, t, { scale: 1, showPaths: true, images, focusPathId: focus })
          return calls
        })()))
        const { ctx, calls } = createFakeCtx()
        renderScene(ctx, scene, t, { scale: 1, showPaths: true, images, focusPathId: undefined })
        expect(calls).toEqual(callsOf(scene, t, true))
      }),
    )
  })

  it('the export never draws a line, faded or not', () => {
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, threePaths(), 0, { scale: 1, showPaths: false, images, focusPathId: 'p1' })
    expect(calls).toEqual(callsOf(threePaths(), 0, false))
  })
})
