import { describe, expect, it } from 'vitest'
import { buildFromPlan } from '../ai/buildFromPlan'
import { appearanceAt } from '../engine'
import { frameTimeMs, sceneLapMs } from '../export/plan'
import { FORMAT_SIZES } from '../render/scene'
import { checkPlan, checkTimes, difference, handChanged, handTimes } from './exportCheckPlan'

const size = FORMAT_SIZES.reel

describe('the export check scene (docs/design/ai-results/export-check)', () => {
  const plan = checkPlan(size)
  const scene = buildFromPlan(plan, { size, photo: { imageId: 'shoe', width: 800, height: 600, fileName: 'sneaker.png' } })
  const looks = scene.objects.map((o) => o.look ?? {})

  it('has every look: fade, pop, wipe, scale, opacity, and a text that leaves early', () => {
    const reveals = new Set(looks.flatMap((l) => [l.enter, l.exit]))
    for (const r of ['fade', 'pop', 'wipe-up']) expect(reveals.has(r as never)).toBe(true)
    expect(looks.some((l) => (l.scaleFrom ?? 1) !== (l.scaleTo ?? 1))).toBe(true)
    expect(looks.some((l) => (l.opacityFrom ?? 1) !== (l.opacityTo ?? 1))).toBe(true)
    const early = scene.objects.find((o) => o.kind === 'text' && (o.look?.endAt ?? Infinity) < plan.duration / 2)
    expect(early).toBeDefined()
    expect(sceneLapMs(scene)).toBe(plan.duration * 1000)
  })

  it('compares four different moments, each one with a look under way, on both exports’ frame grids', () => {
    const moments = checkTimes(plan)
    expect(new Set(moments.map((m) => m.gifFrame)).size).toBe(4)
    for (const m of moments) {
      // a 15 fps GIF frame k is the 30 fps MP4 frame 2k: the same moment on both
      expect(frameTimeMs(15, m.gifFrame)).toBeCloseTo(frameTimeMs(30, 2 * m.gifFrame), 9)
      const t = frameTimeMs(15, m.gifFrame)
      const underWay = looks.some((l) => {
        const s = appearanceAt(l, t, plan.duration * 1000)
        return s.visible && (s.opacity < 1 || s.scale !== 1 || s.wipe.up < 1 || s.wipe.left < 1)
      })
      expect(underWay).toBe(true)
    }
  })

  it('the difference is 0 for the same picture and 255 for black against white', () => {
    const px = (v: number) => ({ width: 2, height: 1, data: [v, v, v, 255, v, v, v, 255] })
    expect(difference(px(10), px(10))).toEqual({ mean: 0, off: 0 })
    expect(difference(px(0), px(255))).toEqual({ mean: 255, off: 100 })
  })
})

describe('the hand-changed check scene', () => {
  const built = buildFromPlan(checkPlan(size), { size, photo: { imageId: 'shoe', width: 800, height: 600, fileName: 'sneaker.png' } })
  const scene = handChanged(built)

  it('has every manual change: gradient, Slow fade, pop out, size, opacity, text style, wipe', () => {
    expect(scene.background).toMatchObject({ kind: 'linear', angle: 45, to: '#6B3FD8' })
    const photo = scene.objects.find((o) => o.kind === 'image')
    expect(photo?.look).toMatchObject({ enter: 'fade', enterDuration: 0.8, exit: 'pop', scaleTo: 1.2, opacityFrom: 0.5 })
    const hook = scene.objects.find((o) => o.kind === 'text')
    expect(hook).toMatchObject({ fontSize: 120, fontWeight: 900, textAlign: 'left', fill: '#FACC15CC' })
    expect(hook?.look?.enter).toBe('wipe-left')
  })

  it('four different moments inside the scene, on the 15 fps grid', () => {
    const moments = handTimes()
    expect(new Set(moments.map((m) => m.gifFrame)).size).toBe(4)
    for (const m of moments) expect(m.gifFrame / 15).toBeLessThan(sceneLapMs(scene) / 1000)
  })
})
