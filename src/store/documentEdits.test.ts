import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { MAX_SMOOTHNESS, movingTimeMs } from '../engine'
import { makePath } from '../engine/testHelpers'
import type { Scene } from '../render/scene'
import { gapForPointer, movePath, removePause, setFeel, setLoop, setReverse, setShowLine, setSmoothness, setSpacing, setSpeed, targetIndexForGap } from './documentEdits'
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

describe('movePath (layer order)', () => {
  const ids = (scene: Scene) => scene.paths.map((p) => p.id)

  it('moves a path to a new place and nothing else', () => {
    const scene = makeTestScene(4)
    expect(ids(movePath('p1', 2)(scene))).toEqual(['p2', 'p3', 'p1', 'p4'])
    expect(ids(movePath('p4', 0)(scene))).toEqual(['p4', 'p1', 'p2', 'p3'])
    expect(movePath('p1', 2)(scene).objects).toBe(scene.objects)
  })

  it('does nothing for the same place, an unknown path or a number that is not a number', () => {
    const scene = makeTestScene(3)
    expect(movePath('p2', 1)(scene)).toBe(scene)
    expect(movePath('zz', 0)(scene)).toBe(scene)
    expect(movePath('p2', Number.NaN)(scene)).toBe(scene)
  })

  it('clamps to the top and the bottom', () => {
    const scene = makeTestScene(3)
    expect(ids(movePath('p2', -5)(scene))).toEqual(['p2', 'p1', 'p3'])
    expect(ids(movePath('p2', 99)(scene))).toEqual(['p1', 'p3', 'p2'])
  })

  it('[PBT] any run of moves keeps the same paths and objects: no duplicates, none lost', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.integer({ min: 1, max: 5 }), fc.integer({ min: -3, max: 9 })), { maxLength: 30 }), (moves) => {
        const start = makeTestScene(5)
        let scene = start
        for (const [n, to] of moves) scene = movePath(`p${n}`, to)(scene)
        expect(ids(scene).sort()).toEqual(ids(start).sort())
        expect(new Set(ids(scene)).size).toBe(5)
        expect(scene.objects).toEqual(start.objects)
        expect(scene.paths.map((p) => JSON.stringify(p)).sort()).toEqual(start.paths.map((p) => JSON.stringify(p)).sort())
      }),
    )
  })

  it('[PBT] a move and its reverse restore the order, and the moved path lands where it was sent', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 4 }), fc.integer({ min: 0, max: 4 }), (from, to) => {
        const scene = makeTestScene(5)
        const id = `p${from + 1}`
        const moved = movePath(id, to)(scene)
        expect(ids(moved)[to]).toBe(id)
        expect(ids(movePath(id, from)(moved))).toEqual(ids(scene))
      }),
    )
  })

  it('[PBT] dropping into a gap lands where the drop line was drawn', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 4 }), fc.integer({ min: 0, max: 5 }), (from, gap) => {
        const scene = makeTestScene(5)
        const id = `p${from + 1}`
        const after = ids(movePath(id, targetIndexForGap(from, gap))(scene))
        const before = ids(scene).filter((x) => x !== id)
        // the dragged row sits just before the row that used to follow the gap
        const gapAmongOthers = gap > from ? gap - 1 : gap
        expect(after).toEqual([...before.slice(0, gapAmongOthers), id, ...before.slice(gapAmongOthers)])
      }),
    )
  })

  it('[PBT] the gap under the pointer is the first row whose middle is below it', () => {
    const rows = Array.from({ length: 4 }, (_, k) => ({ top: k * 52, height: 48 }))
    fc.assert(
      fc.property(fc.double({ min: -50, max: 300, noNaN: true }), (y) => {
        const gap = gapForPointer(y, rows)
        expect(gap >= 0 && gap <= 4).toBe(true)
        if (gap > 0) expect(y).toBeGreaterThanOrEqual((rows[gap - 1] as { top: number; height: number }).top + 24)
        if (gap < 4) expect(y).toBeLessThan((rows[gap] as { top: number; height: number }).top + 24)
      }),
    )
  })
})

describe('setShowLine', () => {
  it('turns a path\'s line off, and removes the field again when it is turned on', () => {
    const scene = makeTestScene()
    const off = setShowLine('p2', false)(scene)
    expect(off.paths.find((p) => p.id === 'p2')?.showLine).toBe(false)
    expect(off.paths.find((p) => p.id === 'p1')).toBe(scene.paths[0])
    const on = setShowLine('p2', true)(off)
    expect('showLine' in (on.paths.find((p) => p.id === 'p2') ?? {})).toBe(false)
  })

  it('does nothing when it is already so, or for an unknown path', () => {
    const scene = makeTestScene()
    expect(setShowLine('p1', true)(scene)).toBe(scene)
    expect(setShowLine('zz', false)(scene)).toBe(scene)
    const off = setShowLine('p1', false)(scene)
    expect(setShowLine('p1', false)(off)).toBe(off)
  })

  it('[PBT] it never changes the engine settings of any path', () => {
    fc.assert(
      fc.property(fc.constantFrom('p1', 'p2', 'p3'), fc.boolean(), (id, show) => {
        const scene = makeTestScene()
        const next = setShowLine(id, show)(scene)
        for (const p of next.paths) {
          const before = scene.paths.find((x) => x.id === p.id)
          expect(p.motion).toBe(before?.motion)
          expect(p.points).toBe(before?.points)
          expect(p.pauses).toBe(before?.pauses)
          expect(p.feel).toBe(before?.feel)
        }
      }),
    )
  })
})
