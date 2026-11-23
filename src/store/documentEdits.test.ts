import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { MAX_SMOOTHNESS, movingTimeMs } from '../engine'
import { makePath } from '../engine/testHelpers'
import type { Scene } from '../render/scene'
import { removePause, setFeel, setLoop, setReverse, setSmoothness, setSpacing, setSpeed } from './documentEdits'
import { MAX_HISTORY } from './history'
import { sliderToSmoothness, smoothnessToSlider } from './smoothMap'
import { makeTestScene } from './testScene'

const anyNumber = fc.oneof(fc.double({ noNaN: false }), fc.integer({ min: -500, max: 500 }))

function pathOf(scene: Scene, id: string) {
  const path = scene.paths.find((p) => p.id === id)
  if (!path) throw new Error('missing path')
  return path
}

describe('documentEdits', () => {
  it('sets each value on the chosen path only', () => {
    const scene = makeTestScene()
    const next = setSpeed('p2', 80)(setSpacing('p2', 30)(setSmoothness('p2', 0.5)(scene)))
    expect(pathOf(next, 'p2').motion).toMatchObject({ speed: 80, spacing: 30, smoothness: 0.5 })
    expect(pathOf(next, 'p1')).toBe(pathOf(scene, 'p1'))
    expect(pathOf(next, 'p3')).toBe(pathOf(scene, 'p3'))
  })

  it('returns the same scene when nothing changes or the id is unknown', () => {
    const scene = makeTestScene()
    const speed = pathOf(scene, 'p1').motion.speed
    expect(setSpeed('p1', speed)(scene)).toBe(scene)
    expect(setSpeed('nope', 10)(scene)).toBe(scene)
    expect(setLoop('p1', pathOf(scene, 'p1').motion.loop)(scene)).toBe(scene)
    expect(setFeel('p1', pathOf(scene, 'p1').feel)(scene)).toBe(scene)
    expect(setSpeed('p1', Number.NaN)(scene)).toBe(scene)
  })

  it('sets loop, reverse and feel', () => {
    const next = setFeel('p1', 'bounce')(setReverse('p1', true)(setLoop('p1', true)(makeTestScene())))
    expect(pathOf(next, 'p1')).toMatchObject({ feel: 'bounce', motion: { loop: true, reverse: true } })
  })

  it('removes a pause point by index, and ignores a wrong index', () => {
    const scene: Scene = {
      ...makeTestScene(1),
      paths: [makePath({ id: 'p1', pauses: [{ at: 0.2, seconds: 1 }, { at: 0.8, seconds: 2 }] })],
    }
    expect(pathOf(removePause('p1', 0)(scene), 'p1').pauses).toEqual([{ at: 0.8, seconds: 2 }])
    expect(removePause('p1', 5)(scene)).toBe(scene)
    expect(removePause('p1', -1)(scene)).toBe(scene)
  })

  it('[PBT] speed, spacing and smoothness always end up in range, and the engine reads the stored value', () => {
    fc.assert(
      fc.property(anyNumber, (v) => {
        const scene = makeTestScene(1)
        const next = setSmoothness('p1', v)(setSpacing('p1', v)(setSpeed('p1', v)(scene)))
        const m = pathOf(next, 'p1').motion
        expect(m.speed >= 0 && m.speed <= 100).toBe(true)
        expect(m.spacing >= 0 && m.spacing <= 100).toBe(true)
        expect(m.smoothness >= 0 && m.smoothness <= MAX_SMOOTHNESS).toBe(true)
        if (Number.isFinite(v)) {
          expect(m.speed).toBe(Math.min(100, Math.max(0, v)))
          expect(movingTimeMs(m.speed)).toBe(10000 - m.speed * 98)
        }
      }),
    )
  })

  it('[PBT] an edit never changes the scene it was given', () => {
    fc.assert(
      fc.property(anyNumber, fc.constantFrom('p1', 'p2', 'zz'), (v, id) => {
        const scene = makeTestScene()
        const before = JSON.stringify(scene)
        setFeel(id, 'zip')(setSpeed(id, v)(setSpacing(id, v)(scene)))
        expect(JSON.stringify(scene)).toBe(before)
      }),
    )
  })

  it('[PBT] a drag of edits ends with the last value', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 1, maxLength: MAX_HISTORY }), (values) => {
        let scene = makeTestScene(1)
        for (const v of values) scene = setSpacing('p1', v)(scene)
        expect(pathOf(scene, 'p1').motion.spacing).toBe(values[values.length - 1])
      }),
    )
  })
})

describe('smoothness slider map', () => {
  it('maps the ends', () => {
    expect(sliderToSmoothness(0)).toBe(0)
    expect(sliderToSmoothness(100)).toBe(MAX_SMOOTHNESS)
    expect(smoothnessToSlider(MAX_SMOOTHNESS)).toBe(100)
  })

  it('[PBT] slider to smoothness and back is stable, and smoothness stays in range', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 100, noNaN: true }), (pos) => {
        const s = sliderToSmoothness(pos)
        expect(s >= 0 && s <= MAX_SMOOTHNESS).toBe(true)
        expect(Math.abs(smoothnessToSlider(s) - pos)).toBeLessThan(0.01)
      }),
    )
  })

  it('[PBT] a bigger slider position never gives less smoothness', () => {
    fc.assert(
      fc.property(fc.double({ min: -50, max: 150, noNaN: true }), fc.double({ min: -50, max: 150, noNaN: true }), (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a]
        return sliderToSmoothness(lo) <= sliderToSmoothness(hi)
      }),
    )
  })
})
