import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { makePath, pathArb } from '../engine/testHelpers'
import { ImageStore } from './imageStore'
import { renderScene } from './renderScene'
import type { Scene } from './scene'
import type { Call } from './testCtx'
import { createFakeCtx } from './testCtx'

const images = new ImageStore()

/** Calls that put colour on the canvas. */
const PAINTS = new Set(['fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'strokeText', 'drawImage'])

interface Clip {
  /** The scene rectangle in canvas pixels, as the clip sets it. */
  x: number
  y: number
  w: number
  h: number
}

/**
 * Walks a recorded render like a canvas would, keeping the transform and the clip, and returns the clip in force at every
 * painting call (null = nothing clips it). `save` and `restore` push and pop both, as a real canvas does.
 */
function clipAtEachPaint(calls: Call[]): { name: string; clip: Clip | null; index: number }[] {
  type State = { m: [number, number, number, number, number, number]; clip: Clip | null }
  let state: State = { m: [1, 0, 0, 1, 0, 0], clip: null }
  const stack: State[] = []
  let pendingRect: [number, number, number, number] | null = null
  const out: { name: string; clip: Clip | null; index: number }[] = []
  calls.forEach((c, index) => {
    const [name, ...args] = c
    if (name === 'save') stack.push({ m: [...state.m], clip: state.clip })
    else if (name === 'restore') state = stack.pop() ?? state
    else if (name === 'setTransform') state.m = args.map(Number) as State['m']
    else if (name === 'beginPath') pendingRect = null
    else if (name === 'rect') pendingRect = args.map(Number) as [number, number, number, number]
    else if (name === 'clip' && pendingRect) {
      const [rx, ry, rw, rh] = pendingRect
      const [a, , , d, e, f] = state.m
      state.clip = { x: a * rx + e, y: d * ry + f, w: a * rw, h: d * rh }
    } else if (PAINTS.has(name)) out.push({ name, clip: state.clip, index })
  })
  return out
}

const sceneArb: fc.Arbitrary<Scene> = fc.array(pathArb, { minLength: 1, maxLength: 3 }).map((paths) => {
  const withIds = paths.map((p, k) => ({
    ...p,
    id: `p${k}`,
    // lines that run well outside the scene on every side
    points: [
      { x: -500, y: -300 },
      { x: 700, y: 400 },
      { x: 1700, y: 2300 },
    ],
  }))
  return {
    width: 1080,
    height: 1920,
    background: '#FFFFFF',
    paths: withIds,
    objects: withIds.flatMap((p, k) => [
      { id: `o${k}`, pathId: p.id, kind: 'shape' as const, shape: 'circle' as const, size: 300, fill: '#6366F1' },
      { id: `t${k}`, pathId: p.id, kind: 'text' as const, text: 'SALE', fontSize: 200, fontWeight: 800, fill: '#000000' },
      { id: `i${k}`, pathId: p.id, kind: 'image' as const, imageId: 'missing', width: 400, height: 400 },
    ]),
  }
})

describe('the scene is the video frame: nothing is painted outside it', () => {
  it('a shape half off the edge is drawn inside the scene clip', () => {
    const scene: Scene = {
      width: 100,
      height: 100,
      background: '#FFFFFF',
      paths: [makePath({ id: 'p', points: [{ x: 0, y: 50 }, { x: 100, y: 50 }] })],
      objects: [{ id: 'o', pathId: 'p', kind: 'shape', shape: 'square', size: 80, fill: '#F97316' }],
    }
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, scene, 0, { scale: 2, showPaths: true, images, origin: { x: 30, y: 40 } })
    const paints = clipAtEachPaint(calls)
    const background = paints[0]
    expect(background?.name).toBe('fillRect')
    expect(background?.clip).toBeNull() // the background itself is the scene rectangle
    const rest = paints.slice(1)
    expect(rest.length).toBeGreaterThan(0)
    for (const p of rest) expect(p.clip).toEqual({ x: 30, y: 40, w: 200, h: 200 }) // scene * scale, placed at the origin
  })

  it('[PBT] every line, marker and object is painted under the scene clip, at any zoom and pan', () => {
    fc.assert(
      fc.property(
        sceneArb,
        fc.double({ min: 0.1, max: 8, noNaN: true }),
        fc.double({ min: -3000, max: 3000, noNaN: true }),
        fc.double({ min: -3000, max: 3000, noNaN: true }),
        fc.integer({ min: 0, max: 20000 }),
        fc.boolean(),
        (scene, scale, ox, oy, t, showPaths) => {
          const { ctx, calls } = createFakeCtx()
          renderScene(ctx, scene, t, { scale, showPaths, images, origin: { x: ox, y: oy } })
          const want = { x: ox, y: oy, w: scene.width * scale, h: scene.height * scale }
          const paints = clipAtEachPaint(calls)
          expect(paints[0]?.clip).toBeNull()
          expect(paints.length).toBeGreaterThan(1)
          for (const p of paints.slice(1)) {
            expect(p.clip).not.toBeNull()
            expect(Math.abs((p.clip?.x ?? 1e9) - want.x)).toBeLessThan(1e-6)
            expect(Math.abs((p.clip?.y ?? 1e9) - want.y)).toBeLessThan(1e-6)
            expect(Math.abs((p.clip?.w ?? 1e9) - want.w)).toBeLessThan(1e-6)
            expect(Math.abs((p.clip?.h ?? 1e9) - want.h)).toBeLessThan(1e-6)
          }
        },
      ),
    )
  })

  it('the clip is released at the end, so the next frame starts clean (save and restore are balanced)', () => {
    fc.assert(
      fc.property(sceneArb, fc.integer({ min: 0, max: 20000 }), (scene, t) => {
        const { ctx, calls } = createFakeCtx()
        renderScene(ctx, scene, t, { scale: 0.5, showPaths: true, images })
        const saves = calls.filter((c) => c[0] === 'save').length
        const restores = calls.filter((c) => c[0] === 'restore').length
        expect(saves).toBe(restores)
        expect(calls[calls.length - 1]?.[0]).toBe('restore')
      }),
    )
  })
})

describe('the export still matches the preview', () => {
  it('[PBT] at the same moment the export draws exactly the same steps as the preview does without its guide, apart from size', () => {
    fc.assert(
      fc.property(sceneArb, fc.integer({ min: 0, max: 20000 }), (scene, t) => {
        const names = (opts: { scale: number; origin?: { x: number; y: number } }) => {
          const { ctx, calls } = createFakeCtx()
          renderScene(ctx, scene, t, { ...opts, showPaths: false, images })
          return calls.map((c) => c[0])
        }
        // the export: scale 1, scene at the corner. the preview: zoomed and moved, guide off.
        expect(names({ scale: 1 })).toEqual(names({ scale: 0.3, origin: { x: 391, y: 311 } }))
      }),
    )
  })

  it('in the export the clip is exactly the canvas (the scene rectangle at scale 1, from the corner), so nothing changes', () => {
    const s: Scene = { width: 1080, height: 1920, background: '#FFFFFF', paths: [makePath({ id: 'p' })], objects: [{ id: 'o', pathId: 'p', kind: 'shape', shape: 'circle', size: 80, fill: '#6366F1' }] }
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, s, 0, { scale: 1, showPaths: false, images })
    const paints = clipAtEachPaint(calls)
    for (const p of paints.slice(1)) expect(p.clip).toEqual({ x: 0, y: 0, w: 1080, h: 1920 })
  })
})
