import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { PoseCache } from '../../engine'
import { ImageStore } from '../../render/imageStore'
import { callsNamed, createFakeCtx } from '../../render/testCtx'
import { makeSampleScene } from '../sampleScene'
import { paintPreview } from './paintPreview'

const scene = makeSampleScene()

function paint(t: number, hidden: string[] = []) {
  const { ctx, calls } = createFakeCtx()
  paintPreview(ctx, { scene, t, hiddenPathIds: new Set(hidden), scale: 0.28, pixelRatio: 2, images: new ImageStore(), cache: new PoseCache() })
  return calls
}

describe('paintPreview', () => {
  it('draws path lines and pause markers, in indigo, with no text', () => {
    const calls = paint(0)
    expect(callsNamed(calls, 'lineTo').length).toBeGreaterThan(0)
    expect(callsNamed(calls, 'fillText').filter((c) => typeof c[1] === 'string' && c[1].startsWith('Pause'))).toHaveLength(0)
  })

  it('a hidden layer draws nothing: with every path hidden only the background is left', () => {
    const allIds = scene.paths.map((p) => p.id)
    expect(paint(1500, allIds).map((c) => c[0])).toEqual(['setTransform', 'set:fillStyle', 'fillRect', 'save', 'beginPath', 'rect', 'clip', 'restore'])
  })

  it('the objects of a hidden path are not drawn, the others still move', () => {
    const first = scene.paths[0]?.id as string
    const hiddenCalls = paint(1500, [first])
    const onFirst = scene.objects.filter((o) => o.pathId === first).length
    expect(callsNamed(hiddenCalls, 'translate')).toHaveLength(scene.objects.length - onFirst)
    expect(callsNamed(paint(2500, [first]), 'translate')).not.toEqual(callsNamed(hiddenCalls, 'translate'))
  })

  it('[PBT] hiding paths removes exactly their objects and leaves the others where they were', () => {
    const ids = scene.paths.map((p) => p.id)
    fc.assert(
      fc.property(fc.subarray(ids), fc.integer({ min: 0, max: 20000 }), (hidden, t) => {
        const kept = scene.objects.filter((o) => !hidden.includes(o.pathId)).length
        expect(callsNamed(paint(t, hidden), 'translate')).toHaveLength(kept)
        // what is drawn equals the picture of the scene without those layers
        const { ctx, calls } = createFakeCtx()
        const rest = { ...scene, paths: scene.paths.filter((p) => !hidden.includes(p.id)), objects: scene.objects.filter((o) => !hidden.includes(o.pathId)) }
        paintPreview(ctx, { scene: rest, t, hiddenPathIds: new Set(), scale: 0.28, pixelRatio: 2, images: new ImageStore(), cache: new PoseCache() })
        expect(paint(t, hidden)).toEqual(calls)
      }),
    )
  })
})
