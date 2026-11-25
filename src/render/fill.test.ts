import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { makePath } from '../engine/testHelpers'
import { ImageStore } from './imageStore'
import { renderScene } from './renderScene'
import type { Scene } from './scene'
import { SCENE_GRADIENTS, fillBackground, fillCss, gradientLine, sameFill } from './fill'
import type { Fill } from './fill'
import type { Ctx2D } from './drawObject'
import { createFakeCtx } from './testCtx'

/** A fake canvas whose gradients remember their stops, so a test can read what was drawn. */
function gradientCtx() {
  const calls: unknown[][] = []
  const ctx = {
    set fillStyle(v: unknown) {
      calls.push(['fillStyle', v])
    },
    createLinearGradient(...args: number[]) {
      const g = { line: args, stops: [] as [number, string][], addColorStop(at: number, c: string) { g.stops.push([at, c]) } }
      calls.push(['createLinearGradient', ...args])
      return g
    },
    fillRect(...args: number[]) {
      calls.push(['fillRect', ...args])
    },
  }
  return { ctx: ctx as unknown as Ctx2D, calls }
}

describe('scene background fill (Spec 4)', () => {
  it('a colour fills as before', () => {
    const { ctx, calls } = createFakeCtx()
    fillBackground(ctx, '#EFE9E1', 100, 50)
    expect(calls).toEqual([
      ['set:fillStyle', '#EFE9E1'],
      ['fillRect', 0, 0, 100, 50],
    ])
  })

  it('a gradient fills with a canvas gradient from its first colour to its last', () => {
    const { ctx, calls } = gradientCtx()
    fillBackground(ctx, SCENE_GRADIENTS[0], 1080, 1920)
    const style = calls.find((c) => c[0] === 'fillStyle')?.[1] as { stops: [number, string][] }
    expect(style.stops).toEqual([
      [0, '#FF5F6D'],
      [1, '#FFC371'],
    ])
    expect(calls[calls.length - 1]).toEqual(['fillRect', 0, 0, 1080, 1920])
  })

  it('135 degrees runs from the top left corner to the bottom right corner of a square, like CSS', () => {
    const l = gradientLine(135, 100, 100)
    expect(l.x0).toBeCloseTo(0, 9)
    expect(l.y0).toBeCloseTo(0, 9)
    expect(l.x1).toBeCloseTo(100, 9)
    expect(l.y1).toBeCloseTo(100, 9)
    const down = gradientLine(180, 100, 40)
    expect([down.x0, down.y0, down.x1, down.y1].map((v) => Math.round(v * 1e9) / 1e9 + 0)).toEqual([50, 0, 50, 40])
  })

  it('[PBT] the gradient line always passes through the centre and reaches the corners (CSS length)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 359 }), fc.integer({ min: 1, max: 4000 }), fc.integer({ min: 1, max: 4000 }), (angle, w, h) => {
        const l = gradientLine(angle, w, h)
        expect((l.x0 + l.x1) / 2).toBeCloseTo(w / 2, 6)
        expect((l.y0 + l.y1) / 2).toBeCloseTo(h / 2, 6)
        const a = (angle * Math.PI) / 180
        expect(Math.hypot(l.x1 - l.x0, l.y1 - l.y0)).toBeCloseTo(Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a)), 6)
      }),
    )
  })

  it('[PBT] preview and export fill the background the same way, for every swatch', () => {
    const fills: Fill[] = ['#FFFFFF', '#000000', ...SCENE_GRADIENTS]
    fc.assert(
      fc.property(fc.constantFrom(...fills), (background) => {
        const scene: Scene = { width: 1080, height: 1920, background, paths: [makePath({ id: 'p' })], objects: [] }
        const first = (showPaths: boolean) => {
          const { ctx, calls } = gradientCtx()
          const proxy = new Proxy(ctx as unknown as Record<string, unknown>, {
            get: (t, k) => (k in t ? t[k as string] : () => undefined),
          }) as unknown as Ctx2D
          renderScene(proxy, scene, 500, { scale: 1, showPaths, images: new ImageStore() })
          // the background: everything up to the first fillRect
          return JSON.stringify(calls.slice(0, calls.findIndex((c) => c[0] === 'fillRect') + 1))
        }
        expect(first(true)).toBe(first(false))
      }),
    )
  })

  it('the card swatches use the same colours as the canvas', () => {
    expect(fillCss(SCENE_GRADIENTS[5])).toBe('linear-gradient(135deg, #FF0092 0%, #6200E1 100%)')
    expect(fillCss('#22C55E')).toBe('#22C55E')
    expect(sameFill('#ffffff', '#FFFFFF')).toBe(true)
    expect(sameFill(SCENE_GRADIENTS[0], { ...SCENE_GRADIENTS[0] })).toBe(true)
    expect(sameFill(SCENE_GRADIENTS[0], '#FF5F6D')).toBe(false)
    expect(SCENE_GRADIENTS).toHaveLength(7)
  })
})
