import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { PoseCache, preparePath, rawPose } from '../engine'
import { makePath } from '../engine/testHelpers'
import { ImageStore } from './imageStore'
import { LINE_DASH, LINE_WIDTH, renderScene } from './renderScene'
import type { Scene } from './scene'
import { callsNamed, createFakeCtx } from './testCtx'

const line = [{ x: 0, y: 0 }, { x: 800, y: 0 }]

function sceneWith(objects: Scene['objects'], pathOverrides: Parameters<typeof makePath>[0] = {}): Scene {
  return {
    width: 1080,
    height: 1920,
    background: '#EFE9E1',
    paths: [makePath({ id: 'p', points: line, pauses: [{ at: 0.5, seconds: 1.5 }], ...pathOverrides })],
    objects,
  }
}

const circle: Scene['objects'][number] = { id: 'c', pathId: 'p', kind: 'shape', shape: 'circle', size: 80, fill: '#6366F1' }
const options = { scale: 1, showPaths: false, images: new ImageStore() }

describe('renderScene', () => {
  it('sets the scale first and fills the background', () => {
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, sceneWith([]), 0, { ...options, scale: 0.25 })
    expect(calls[0]).toEqual(['setTransform', 0.25, 0, 0, 0.25, 0, 0])
    expect(calls[1]).toEqual(['set:fillStyle', '#EFE9E1'])
    expect(calls[2]).toEqual(['fillRect', 0, 0, 1080, 1920])
  })

  it('draws no path line or pause marker in export mode', () => {
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, sceneWith([circle]), 100, { ...options, showPaths: false })
    expect(callsNamed(calls, 'stroke')).toHaveLength(0)
    expect(callsNamed(calls, 'lineTo')).toHaveLength(0)
    expect(callsNamed(calls, 'fillText')).toHaveLength(0)
  })

  it('shows the path line and pause marker in indigo, with no start or end dot and no text', () => {
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, sceneWith([circle]), 100, { ...options, showPaths: true })
    expect(callsNamed(calls, 'lineTo')).toHaveLength(1)
    // the line and the pause marker's rim only (James, 2026-11-25: no start ring or end dot)
    expect(callsNamed(calls, 'stroke')).toHaveLength(2)
    expect(callsNamed(calls, 'arc')).toHaveLength(2) // the pause marker's disc and the circle object, no end dots
    expect(callsNamed(calls, 'fillText')).toHaveLength(0)
    expect(calls).toContainEqual(['set:strokeStyle', '#6366F1'])
    expect(calls).toContainEqual(['set:fillStyle', '#6366F1'])
    expect(calls.some((c) => c[0].startsWith('set:') && String(c[1]).toUpperCase() === '#F97316')).toBe(false)
  })

  it('sizes the guide by guideScale when it is given (a dense screen)', () => {
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, sceneWith([]), 0, { ...options, showPaths: true, scale: 0.5, guideScale: 0.25 })
    expect(calls).toContainEqual(['set:lineWidth', LINE_WIDTH * 4]) // 1.5 px on screen
    expect(LINE_WIDTH).toBe(1.5) // James, 2026-11-27 (was 2)
    expect(calls).toContainEqual(['setLineDash', LINE_DASH.map((d) => d * 4)]) // 6 on, 4 off on screen
  })

  it('the line is dashed, 1.5 px, in its colour, one stroke; the pause markers are never dashed', () => {
    const withPause = sceneWith([], { pauses: [{ at: 0.5, seconds: 1 }] })
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, withPause, 0, { ...options, showPaths: true, scale: 1 })
    const dash = calls.findIndex((c) => c[0] === 'setLineDash' && (c[1] as number[]).length === 2)
    const lineStroke = calls.findIndex((c, i) => i > dash && c[0] === 'stroke')
    const undash = calls.findIndex((c, i) => i > lineStroke && c[0] === 'setLineDash' && (c[1] as number[]).length === 0)
    const marker = calls.findIndex((c) => c[0] === 'arc' && c[3] === 13)
    expect(dash).toBeGreaterThan(-1)
    expect(calls[dash]?.[1]).toEqual([6, 4])
    expect(undash).toBeGreaterThan(lineStroke)
    expect(marker).toBeGreaterThan(undash) // the marker's rim is drawn solid, as before
    expect(calls.filter((c) => c[0] === 'set:strokeStyle' && c[1] === '#6366F1')).toHaveLength(1)
    // no start dot or end arrow: the only arc is the pause marker
    expect(callsNamed(calls, 'arc').filter((c) => c[3] !== 13 * 1)).toHaveLength(0)
  })

  it('keeps the guide the same size on screen when the preview is scaled down', () => {
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, sceneWith([]), 0, { ...options, showPaths: true, scale: 0.25 })
    expect(calls).toContainEqual(['set:lineWidth', LINE_WIDTH * 4]) // 1.5 px on screen
  })

  it('moves each object to the engine position and angle', () => {
    const scene = sceneWith([circle], { motion: { faceDirection: true, speed: 50 } })
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, scene, 1500, options)
    const want = rawPose(scene.paths[0], preparePath(line), 0, 1500)
    expect(callsNamed(calls, 'translate')[0]).toEqual(['translate', want.x, want.y])
    expect(callsNamed(calls, 'rotate')[0]).toEqual(['rotate', want.angle])
    expect(callsNamed(calls, 'arc')).toHaveLength(1)
  })

  it('gives each object on a path its own slot (train order)', () => {
    const second = { ...circle, id: 'c2' }
    const scene = sceneWith([circle, second], { motion: { speed: 50, spacing: 10 } })
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, scene, 0, options)
    const [a, b] = callsNamed(calls, 'translate')
    expect(a[1]).toBe(0)
    expect(b[1] as number).toBeGreaterThan(0)
  })

  it('draws text, squares and stars', () => {
    const { ctx, calls } = createFakeCtx()
    renderScene(
      ctx,
      sceneWith([
        { id: 't', pathId: 'p', kind: 'text', text: 'SALE', fontSize: 64, fontWeight: 800, fill: '#000' },
        { id: 's', pathId: 'p', kind: 'shape', shape: 'square', size: 50, fill: '#000' },
        { id: 'r', pathId: 'p', kind: 'shape', shape: 'star', size: 90, fill: '#000' },
      ]),
      0,
      options,
    )
    expect(callsNamed(calls, 'fillText')[0][1]).toBe('SALE')
    expect(callsNamed(calls, 'set:font')[0][1]).toBe('800 64px Inter, sans-serif')
    expect(callsNamed(calls, 'closePath')).toHaveLength(1)
    expect(callsNamed(calls, 'lineTo')).toHaveLength(9) // star: 10 points, first is a moveTo
    expect(callsNamed(calls, 'save')).toHaveLength(4) // one for the scene clip, one for each object
    expect(callsNamed(calls, 'restore')).toHaveLength(4)
  })

  it('draws an image when it is loaded', () => {
    const images = new ImageStore()
    const source = {} as CanvasImageSource
    images.set('shoe', { source, width: 200, height: 100 })
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, sceneWith([{ id: 'i', pathId: 'p', kind: 'image', imageId: 'shoe', width: 200, height: 100 }]), 0, { ...options, images })
    expect(callsNamed(calls, 'drawImage')[0]).toEqual(['drawImage', source, -100, -50, 200, 100])
  })

  it('draws a placeholder when the image is missing, and does not throw', () => {
    const { ctx, calls } = createFakeCtx()
    const scene = sceneWith([{ id: 'i', pathId: 'p', kind: 'image', imageId: 'nope', width: 200, height: 100 }])
    expect(() => renderScene(ctx, scene, 0, options)).not.toThrow()
    expect(callsNamed(calls, 'drawImage')).toHaveLength(0)
    expect(callsNamed(calls, 'strokeRect')).toHaveLength(1)
  })

  it('draws a placeholder when drawing the image fails', () => {
    const images = new ImageStore()
    images.set('bad', { source: {} as CanvasImageSource, width: 10, height: 10 })
    const fake = createFakeCtx()
    fake.failOn('drawImage')
    const scene = sceneWith([{ id: 'i', pathId: 'p', kind: 'image', imageId: 'bad', width: 200, height: 100 }])
    expect(() => renderScene(fake.ctx, scene, 0, { ...options, images })).not.toThrow()
    expect(callsNamed(fake.calls, 'strokeRect')).toHaveLength(1)
  })

  it('keeps going if one object fails to draw', () => {
    const fake = createFakeCtx()
    fake.failOn('arc')
    const scene = sceneWith([circle, { id: 't', pathId: 'p', kind: 'text', text: 'ok', fontSize: 20, fontWeight: 400, fill: '#000' }])
    expect(() => renderScene(fake.ctx, scene, 0, options)).not.toThrow()
    expect(callsNamed(fake.calls, 'fillText')[0][1]).toBe('ok')
    expect(callsNamed(fake.calls, 'save')).toHaveLength(callsNamed(fake.calls, 'restore').length)
  })

  it('skips objects whose path does not exist', () => {
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, sceneWith([{ ...circle, pathId: 'ghost' }]), 0, options)
    expect(callsNamed(calls, 'translate')).toHaveLength(0)
  })

  it('does not throw for an empty scene or an empty path', () => {
    const { ctx } = createFakeCtx()
    expect(() => renderScene(ctx, { ...sceneWith([]), paths: [], objects: [] }, 0, { ...options, showPaths: true })).not.toThrow()
    expect(() => renderScene(ctx, sceneWith([circle], { points: [] }), 0, { ...options, showPaths: true })).not.toThrow()
  })

  it('uses a PoseCache when given one, with identical drawing', () => {
    const scene = sceneWith([circle], { motion: { smoothness: 0.6, speed: 50 } })
    const cache = new PoseCache()
    const a = createFakeCtx()
    const b = createFakeCtx()
    renderScene(a.ctx, scene, 2000, { ...options, cache })
    renderScene(b.ctx, scene, 2000, options)
    expect(cache.stats.stepsRun).toBeGreaterThan(0)
    expect(a.calls).toEqual(b.calls)
  })

  it('[PBT] drawing the same time twice gives the same calls (preview and export match)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 20000 }), fc.double({ min: 0, max: 0.95, noNaN: true }), (t, smoothness) => {
        const scene = sceneWith([circle, { ...circle, id: 'c2' }], { motion: { smoothness, spacing: 15, loop: true } })
        const a = createFakeCtx()
        const b = createFakeCtx()
        renderScene(a.ctx, scene, t, { ...options, cache: new PoseCache() })
        renderScene(b.ctx, scene, t, options)
        return JSON.stringify(a.calls) === JSON.stringify(b.calls)
      }),
      { numRuns: 25 },
    )
  })
})

describe('layer order', () => {
  const two: Scene = {
    width: 1080,
    height: 1920,
    background: '#EFE9E1',
    paths: [makePath({ id: 'top', points: line }), makePath({ id: 'bottom', points: line })],
    objects: [
      { id: 'a', pathId: 'top', kind: 'shape', shape: 'circle', size: 80, fill: '#111111' },
      { id: 'b', pathId: 'bottom', kind: 'shape', shape: 'circle', size: 80, fill: '#222222' },
    ],
  }

  it('the first path is the top row, so it is drawn last, on top of the rows below', () => {
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, two, 0, options)
    const fills = callsNamed(calls, 'set:fillStyle').map((c) => c[1])
    expect(fills.indexOf('#222222')).toBeLessThan(fills.indexOf('#111111'))
  })

  it('while editing, lines sit under the objects, the selected path\'s line on top; pause markers always on top', () => {
    const withPause: Scene = { ...two, paths: two.paths.map((p) => ({ ...p, pauses: [{ at: 0.5, seconds: 1 }] })) }
    const draw = (raised?: ReadonlySet<string>) => {
      const { ctx, calls } = createFakeCtx()
      renderScene(ctx, withPause, 0, { ...options, showPaths: true, raisedPathIds: raised })
      const names = calls.map((c) => (c[0] === 'set:fillStyle' ? `fill ${String(c[1])}` : c[0]))
      // the objects are circles too, so find the guide by its dashes and its marker discs (13 px)
      const firstObject = Math.min(names.indexOf('fill #111111'), names.indexOf('fill #222222'))
      const lastObject = Math.max(names.lastIndexOf('fill #111111'), names.lastIndexOf('fill #222222'))
      const dashes = calls.map((c, i) => (c[0] === 'setLineDash' && (c[1] as number[]).length === 2 ? i : -1)).filter((i) => i >= 0)
      const markers = calls.map((c, i) => (c[0] === 'arc' && c[3] === 13 ? i : -1)).filter((i) => i >= 0)
      return { calls, firstObject, lastObject, dashes, markers }
    }
    // nothing selected: each line directly under its own path's objects (James, 3 Dec), so the top layer's line comes
    // after the bottom layer's objects
    const none = draw()
    expect(none.dashes).toHaveLength(2)
    expect(none.dashes[0]).toBeLessThan(none.firstObject)
    expect(none.dashes[1]).toBeGreaterThan(none.firstObject)
    expect(none.dashes[1]).toBeLessThan(none.lastObject)
    // one selected: its line on top, the other still under (James, 2026-11-27)
    const one = draw(new Set([two.paths[0]?.id as string]))
    expect(one.dashes.filter((d) => d < one.firstObject)).toHaveLength(1)
    expect(one.dashes.filter((d) => d > one.lastObject)).toHaveLength(1)
    const firstLine = none.dashes[0] as number
    const lastObject = none.lastObject
    const markers = none.markers
    const calls = none.calls
    expect(firstLine).toBeLessThan(lastObject)
    expect(markers).toHaveLength(2)
    expect(Math.min(...markers)).toBeGreaterThan(lastObject)
    // one stroke per line: no outline or second, wider stroke
    expect(calls.filter((c) => c[0] === 'set:lineWidth' && c[1] === LINE_WIDTH)).toHaveLength(2)
    const exported = createFakeCtx()
    renderScene(exported.ctx, withPause, 0, { ...options, showPaths: false })
    expect(exported.calls.filter((c) => (c[0] === 'set:strokeStyle' && c[1] === '#6366F1') || (c[0] === 'arc' && c[3] === 13))).toHaveLength(0)
    const objectFills = (cs: typeof calls) => callsNamed(cs, 'set:fillStyle').map((c) => c[1]).filter((f) => f === '#111111' || f === '#222222')
    expect(objectFills(exported.calls)).toEqual(objectFills(calls))
  })

  it('[PBT] for any number of paths, the draw order is the reverse of the row order', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 6 }), (n) => {
        const paths = Array.from({ length: n }, (_, k) => makePath({ id: `p${k}`, points: line }))
        const fillOf = (k: number) => `#0000${k}0`
        const objects: Scene['objects'] = paths.map((p, k) => ({ id: `o${k}`, pathId: p.id, kind: 'shape', shape: 'circle', size: 80, fill: fillOf(k) }))
        const { ctx, calls } = createFakeCtx()
        renderScene(ctx, { ...two, paths, objects }, 0, options)
        const fills = callsNamed(calls, 'set:fillStyle')
          .map((c) => String(c[1]))
          .filter((f) => /^#0000\d0$/.test(f))
        expect(fills).toEqual(objects.map((_, k) => fillOf(k)).reverse())
      }),
    )
  })
})
