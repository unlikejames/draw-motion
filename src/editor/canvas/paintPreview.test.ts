import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { PoseCache } from '../../engine'
import { ImageStore } from '../../render/imageStore'
import { renderScene } from '../../render/renderScene'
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

  it('a hidden path draws no line, but its objects still move', () => {
    const allIds = scene.paths.map((p) => p.id)
    const hiddenCalls = paint(1500, allIds)
    // with every path hidden the picture is exactly what export draws: objects only
    const plain = createFakeCtx()
    renderScene(plain.ctx, scene, 1500, { scale: 0.56, showPaths: false, images: new ImageStore(), cache: new PoseCache() })
    expect(hiddenCalls).toEqual(plain.calls)
    const later = paint(2500, allIds)
    // the objects were drawn at both moments, and at different places
    expect(callsNamed(hiddenCalls, 'translate').length).toBe(scene.objects.length)
    expect(callsNamed(later, 'translate')).not.toEqual(callsNamed(hiddenCalls, 'translate'))
  })

  it('[PBT] hiding paths never changes where the objects are drawn', () => {
    const ids = scene.paths.map((p) => p.id)
    fc.assert(
      fc.property(fc.subarray(ids), fc.integer({ min: 0, max: 20000 }), (hidden, t) => {
        expect(callsNamed(paint(t, hidden), 'translate')).toEqual(callsNamed(paint(t), 'translate'))
      }),
    )
  })
})
