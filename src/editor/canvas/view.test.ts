import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { FIT_MAX_SCALE, MAX_SCALE, MIN_SCALE, clampScale, fitView, gridValues, panBy, sceneToScreen, screenToScene, wheelFactor, zoomAt } from './view'
import type { View } from './view'

const region = { left: 352, top: 86, width: 736, height: 797 }
const scene = { width: 1920, height: 1080 }

const viewArb: fc.Arbitrary<View> = fc.record({
  scale: fc.double({ min: 0.2, max: 4, noNaN: true }),
  x: fc.double({ min: -3000, max: 3000, noNaN: true }),
  y: fc.double({ min: -3000, max: 3000, noNaN: true }),
})
const pointArb = fc.record({ x: fc.double({ min: -2000, max: 4000, noNaN: true }), y: fc.double({ min: -2000, max: 3000, noNaN: true }) })

describe('fit view', () => {
  it('puts a 1920 x 1080 scene at 658 x 370 where Figma frame 02 has it (391, 311) in a 1440 x 1024 window', () => {
    const v = fitView(scene, region)
    expect(v.scale).toBeCloseTo(FIT_MAX_SCALE, 10)
    expect(v.x).toBeCloseTo(391, 0)
    expect(v.y).toBeCloseTo(311, 0)
  })

  it('shrinks to keep clear of the bars in a shorter window (1430 x 757)', () => {
    const short = { left: 352, top: 86, width: 726, height: 757 - 120 - 86 - 21 }
    const v = fitView(scene, short)
    expect(v.scale).toBeLessThanOrEqual(FIT_MAX_SCALE)
    expect(v.y).toBeGreaterThanOrEqual(short.top + 23)
    expect(v.y + 1080 * v.scale).toBeLessThanOrEqual(short.top + short.height + 1e-9)
  })

  it('[PBT] the fit view always keeps the whole scene and its label inside the region, centred', () => {
    fc.assert(
      fc.property(fc.integer({ min: 200, max: 2200 }), fc.integer({ min: 200, max: 2200 }), fc.integer({ min: 300, max: 1400 }), fc.integer({ min: 200, max: 1200 }), (sw, sh, rw, rh) => {
        const r = { left: 100, top: 50, width: rw, height: rh }
        const v = fitView({ width: sw, height: sh }, r)
        expect(v.scale).toBeGreaterThanOrEqual(MIN_SCALE)
        expect(v.scale).toBeLessThanOrEqual(FIT_MAX_SCALE + 1e-12)
        if (v.scale > MIN_SCALE) {
          expect(v.x).toBeGreaterThanOrEqual(r.left - 1e-6)
          expect(v.x + sw * v.scale).toBeLessThanOrEqual(r.left + r.width + 1e-6)
          expect(v.y - 23).toBeGreaterThanOrEqual(r.top - 1e-6)
          expect(v.y + sh * v.scale).toBeLessThanOrEqual(r.top + r.height + 1e-6)
          expect(Math.abs(v.x - r.left - (r.left + r.width - (v.x + sw * v.scale)))).toBeLessThan(1e-6)
        }
      }),
    )
  })

  it('[PBT] fit does not depend on any earlier zoom or pan, and at fit the grid has no zoom and no shift', () => {
    fc.assert(
      fc.property(fc.integer({ min: 200, max: 2200 }), (sw) => {
        const once = fitView({ width: sw, height: 1080 }, region)
        const twice = fitView({ width: sw, height: 1080 }, region)
        expect(twice).toEqual(once)
        expect(gridValues(once, twice)).toEqual({ zoom: 1, x: 0, y: 0 })
      }),
    )
  })
})

describe('zoom', () => {
  it('stays between 10% and 800%', () => {
    expect(clampScale(0.001)).toBe(MIN_SCALE)
    expect(clampScale(99)).toBe(MAX_SCALE)
    expect(clampScale(Number.NaN)).toBe(MIN_SCALE)
    const v: View = { scale: 7, x: 0, y: 0 }
    expect(zoomAt(v, 10, { x: 5, y: 5 }).scale).toBe(MAX_SCALE)
    expect(zoomAt({ scale: 0.12, x: 0, y: 0 }, 0.01, { x: 5, y: 5 }).scale).toBe(MIN_SCALE)
  })

  it('ignores a factor that is not a positive number', () => {
    const v: View = { scale: 1, x: 3, y: 4 }
    expect(zoomAt(v, 0, { x: 0, y: 0 })).toBe(v)
    expect(zoomAt(v, Number.NaN, { x: 0, y: 0 })).toBe(v)
  })

  it('[PBT] the scale always stays within 10% to 800%, after any run of zooms and pans', () => {
    fc.assert(
      fc.property(viewArb, fc.array(fc.tuple(fc.double({ min: 0.05, max: 20, noNaN: true }), pointArb), { maxLength: 20 }), (start, steps) => {
        let v = start
        for (const [f, a] of steps) v = panBy(zoomAt(v, f, a), 3, -2)
        expect(v.scale >= MIN_SCALE && v.scale <= MAX_SCALE).toBe(true)
      }),
    )
  })

  it('[PBT] zooming then the inverse zoom at the same spot returns to the same view', () => {
    fc.assert(
      fc.property(viewArb, fc.double({ min: 0.5, max: 2, noNaN: true }), pointArb, (v, f, anchor) => {
        // only where neither step is cut off by the 10% to 800% limits
        fc.pre(v.scale * f >= MIN_SCALE && v.scale * f <= MAX_SCALE)
        const back = zoomAt(zoomAt(v, f, anchor), 1 / f, anchor)
        expect(back.scale).toBeCloseTo(v.scale, 9)
        expect(Math.abs(back.x - v.x)).toBeLessThan(1e-6)
        expect(Math.abs(back.y - v.y)).toBeLessThan(1e-6)
      }),
    )
  })

  it('[PBT] the spot under the pointer stays under the pointer', () => {
    fc.assert(
      fc.property(viewArb, fc.double({ min: 0.3, max: 3, noNaN: true }), pointArb, (v, f, anchor) => {
        const before = screenToScene(v, anchor)
        const after = screenToScene(zoomAt(v, f, anchor), anchor)
        expect(Math.abs(after.x - before.x)).toBeLessThan(1e-6)
        expect(Math.abs(after.y - before.y)).toBeLessThan(1e-6)
      }),
    )
  })

  it('[PBT] a click maps to the scene within 1px at any zoom and pan, and back', () => {
    fc.assert(
      fc.property(viewArb, fc.array(fc.tuple(fc.double({ min: 0.1, max: 10, noNaN: true }), pointArb), { maxLength: 8 }), pointArb, (start, steps, click) => {
        let v = start
        for (const [f, a] of steps) v = zoomAt(v, f, a)
        const there = screenToScene(v, click)
        const back = sceneToScreen(v, there)
        expect(Math.abs(back.x - click.x)).toBeLessThan(1)
        expect(Math.abs(back.y - click.y)).toBeLessThan(1)
        const again = screenToScene(v, back)
        expect(Math.abs(again.x - there.x)).toBeLessThan(1)
        expect(Math.abs(again.y - there.y)).toBeLessThan(1)
      }),
    )
  })

  it('panning moves the scene by exactly that much, and never changes the scale', () => {
    fc.assert(
      fc.property(viewArb, fc.double({ min: -500, max: 500, noNaN: true }), fc.double({ min: -500, max: 500, noNaN: true }), (v, dx, dy) => {
        const p = panBy(v, dx, dy)
        expect(p.scale).toBe(v.scale)
        expect(p.x - v.x).toBeCloseTo(dx, 9)
        expect(p.y - v.y).toBeCloseTo(dy, 9)
      }),
    )
  })

  it('the wheel factor zooms in for a negative delta, out for a positive one, and caps big steps', () => {
    expect(wheelFactor(-10)).toBeGreaterThan(1)
    expect(wheelFactor(10)).toBeLessThan(1)
    expect(wheelFactor(0)).toBe(1)
    expect(wheelFactor(-100000)).toBe(wheelFactor(-100))
    expect(wheelFactor(Number.NaN)).toBe(1)
  })
})

describe('dot grid values', () => {
  it('at fit the grid is exactly as in Figma: no zoom, no shift', () => {
    const fit = fitView(scene, region)
    expect(gridValues(fit, fit)).toEqual({ zoom: 1, x: 0, y: 0 })
  })

  it('[PBT] a grid dot stays glued to the same scene point at any zoom and pan', () => {
    fc.assert(
      fc.property(viewArb, pointArb, (v, dot) => {
        const fit = fitView(scene, region)
        const g = gridValues(v, fit)
        // the dot at page position `dot` at fit is the scene point q; with the new view it is drawn at dot * zoom + offset
        const q = screenToScene(fit, dot)
        const drawn = sceneToScreen(v, q)
        expect(Math.abs(dot.x * g.zoom + g.x - drawn.x)).toBeLessThan(1e-6)
        expect(Math.abs(dot.y * g.zoom + g.y - drawn.y)).toBeLessThan(1e-6)
      }),
    )
  })
})
