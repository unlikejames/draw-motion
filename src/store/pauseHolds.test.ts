import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { lapLengthMs, movingTimeMs, normalizePauses } from '../engine'
import type { PauseOverride, PausePoint } from '../engine'
import { makePath } from '../engine/testHelpers'
import type { Scene } from '../render/scene'
import { setPauseSeconds } from './documentEdits'
import { HOLD_PRECISION, MAX_HOLD_SECONDS, formatSeconds, holdFor, parseHold, roundHold, setHold } from './pauseHolds'
import { makeTestScene } from './testScene'

const IDS = ['a', 'b', 'c']
const halfSeconds = fc.integer({ min: 0, max: 20 }).map((n) => n / 2)

const overrideArb: fc.Arbitrary<PauseOverride> = fc.oneof(
  fc.constant<PauseOverride>({ stops: false }),
  fc.constant<PauseOverride>({ stops: true }),
  halfSeconds.map((seconds): PauseOverride => ({ stops: true, seconds })),
)

const pauseArb: fc.Arbitrary<PausePoint> = fc
  .record({
    at: fc.integer({ min: 1, max: 19 }).map((n) => n / 20),
    seconds: halfSeconds,
    overrides: fc.dictionary(fc.constantFrom(...IDS), overrideArb),
  })
  .map(({ at, seconds, overrides }) => (Object.keys(overrides).length > 0 ? { at, seconds, overrides } : { at, seconds }))

/** No stored override says the same as the default. */
function hasRedundantOverride(pause: PausePoint): boolean {
  return Object.values(pause.overrides ?? {}).some((o) => (o.stops ? (o.seconds ?? pause.seconds) === pause.seconds : pause.seconds === 0))
}

describe('holdFor and setHold', () => {
  it('everyone holds for the point\'s own seconds until changed', () => {
    const pause: PausePoint = { at: 0.5, seconds: 1.5 }
    expect(IDS.map((id) => holdFor(pause, id))).toEqual([1.5, 1.5, 1.5])
  })

  it('0 writes a pass, another value writes an own hold, the default removes the override', () => {
    const pause: PausePoint = { at: 0.5, seconds: 1.5 }
    const passes = setHold(pause, 'a', 0)
    expect(passes.overrides).toEqual({ a: { stops: false } })
    expect(holdFor(passes, 'a')).toBe(0)
    const own = setHold(passes, 'a', 3)
    expect(own.overrides).toEqual({ a: { stops: true, seconds: 3 } })
    const back = setHold(own, 'a', 1.5)
    expect(back).toEqual({ at: 0.5, seconds: 1.5 })
    expect('overrides' in back).toBe(false)
  })

  it('keeps other objects\' overrides and returns the same pause when nothing changes', () => {
    const pause: PausePoint = { at: 0.5, seconds: 1.5, overrides: { b: { stops: false } } }
    expect(setHold(pause, 'a', 1.5)).toBe(pause)
    expect(setHold(pause, 'b', 0)).toBe(pause)
    expect(setHold(pause, 'a', Number.NaN)).toBe(pause)
    expect(setHold(pause, 'a', 2).overrides).toEqual({ a: { stops: true, seconds: 2 }, b: { stops: false } })
  })

  it('keeps decimals to hundredths and stays within 0-600 (James, 2026-11-25)', () => {
    expect(MAX_HOLD_SECONDS).toBe(600)
    expect(roundHold(1.3)).toBe(1.3)
    expect(roundHold(0.1 + 0.2)).toBe(0.3)
    expect(roundHold(200)).toBe(200)
    expect(roundHold(600.4)).toBe(600)
    expect(roundHold(-4)).toBe(0)
    expect(roundHold(9999)).toBe(MAX_HOLD_SECONDS)
  })

  it('a pause with a default of 0: everybody passes until given seconds', () => {
    const pause: PausePoint = { at: 0.5, seconds: 0 }
    expect(setHold(pause, 'a', 0)).toBe(pause)
    expect(holdFor(setHold(pause, 'a', 2), 'a')).toBe(2)
  })

  it('[PBT] the hold read back is the rounded, clamped value', () => {
    fc.assert(
      fc.property(pauseArb, fc.constantFrom(...IDS), fc.double({ min: -5, max: 700, noNaN: true }), (pause, id, seconds) => {
        const next = setHold(pause, id, seconds)
        expect(holdFor(next, id)).toBe(roundHold(seconds))
        const h = holdFor(next, id)
        expect(h >= 0 && h <= MAX_HOLD_SECONDS).toBe(true)
        expect(Number.isInteger(Math.round(h * HOLD_PRECISION * 1e6) / 1e6)).toBe(true)
      }),
    )
  })

  it('[PBT] changing one object never changes another, and never changes the input', () => {
    fc.assert(
      fc.property(pauseArb, fc.constantFrom(...IDS), fc.double({ min: 0, max: 10, noNaN: true }), (pause, id, seconds) => {
        const before = JSON.stringify(pause)
        const next = setHold(pause, id, seconds)
        expect(JSON.stringify(pause)).toBe(before)
        for (const other of IDS.filter((x) => x !== id)) expect(holdFor(next, other)).toBe(holdFor(pause, other))
      }),
    )
  })

  it('[PBT] after any run of changes no stored override equals the default', () => {
    fc.assert(
      fc.property(
        fc.record({ at: fc.constant(0.5), seconds: halfSeconds }),
        fc.array(fc.tuple(fc.constantFrom(...IDS), fc.double({ min: 0, max: 10, noNaN: true })), { maxLength: 15 }),
        (start, steps) => {
          let pause: PausePoint = start
          for (const [id, seconds] of steps) pause = setHold(pause, id, seconds)
          expect(hasRedundantOverride(pause)).toBe(false)
        },
      ),
    )
  })
})

describe('the card agrees with the engine', () => {
  it('[PBT] holdFor equals the engine\'s own hold for every object', () => {
    fc.assert(
      fc.property(pauseArb, fc.constantFrom(...IDS), (pause, id) => {
        const engineMs = normalizePauses([pause], id)[0]?.ms ?? 0
        expect(holdFor(pause, id) * 1000).toBe(engineMs)
      }),
    )
  })

  it('[PBT] trip time = moving time + the object\'s holds, and an object at 0 never holds', () => {
    fc.assert(
      fc.property(fc.array(pauseArb, { maxLength: 3 }), fc.constantFrom(...IDS), fc.integer({ min: 0, max: 100 }), (pauses, id, speed) => {
        const path = makePath({ pauses, motion: { speed } })
        const holds = pauses.reduce((sum, p) => sum + holdFor(p, id), 0)
        expect(lapLengthMs(path, id)).toBe(movingTimeMs(speed) + holds * 1000)
        const passing = pauses.map((p) => setHold(p, id, 0))
        expect(lapLengthMs(makePath({ pauses: passing, motion: { speed } }), id)).toBe(movingTimeMs(speed))
      }),
    )
  })

  it('[PBT] dropping an override that equals the default does not change the timeline', () => {
    fc.assert(
      fc.property(pauseArb, fc.constantFrom(...IDS), (pause, id) => {
        const explicit: PausePoint = { ...pause, overrides: { ...pause.overrides, [id]: { stops: true, seconds: pause.seconds } } }
        const cleaned = setHold(explicit, id, pause.seconds)
        expect(lapLengthMs(makePath({ pauses: [cleaned] }), id)).toBe(lapLengthMs(makePath({ pauses: [explicit] }), id))
      }),
    )
  })
})

describe('setPauseSeconds', () => {
  const scene: Scene = { ...makeTestScene(1), paths: [makePath({ id: 'p1', pauses: [{ at: 0.5, seconds: 1.5 }] })] }

  it('changes one object\'s hold at one pause point', () => {
    const next = setPauseSeconds('p1', 0, 'a', 3)(scene)
    expect(holdFor(next.paths[0]?.pauses[0] as PausePoint, 'a')).toBe(3)
    expect(holdFor(next.paths[0]?.pauses[0] as PausePoint, 'b')).toBe(1.5)
  })

  it('does nothing for an unknown path or pause point, or an unchanged hold', () => {
    expect(setPauseSeconds('zz', 0, 'a', 3)(scene)).toBe(scene)
    expect(setPauseSeconds('p1', 4, 'a', 3)(scene)).toBe(scene)
    expect(setPauseSeconds('p1', 0, 'a', 1.5)(scene)).toBe(scene)
  })
})

describe('typing the seconds', () => {
  it('reads whole numbers, decimals with a point or a comma, and clamps to 0-600', () => {
    expect(parseHold('200')).toBe(200)
    expect(parseHold(' 0.5 ')).toBe(0.5)
    expect(parseHold('0,25')).toBe(0.25)
    expect(parseHold('.5')).toBe(0.5)
    expect(parseHold('3.')).toBe(3)
    expect(parseHold('0')).toBe(0)
    expect(parseHold('9999')).toBe(600)
    expect(parseHold('1.234')).toBe(1.23)
  })

  it('ignores anything that is not a plain number', () => {
    for (const text of ['', ' ', 'abc', '-1', '1e3', '1.2.3', '2s', 'NaN', 'Infinity']) expect(parseHold(text)).toBeNull()
  })

  it('shows at most two decimals and no trailing zeros', () => {
    expect(formatSeconds(3)).toBe('3')
    expect(formatSeconds(1.5)).toBe('1.5')
    expect(formatSeconds(0.25)).toBe('0.25')
    expect(formatSeconds(0.1 + 0.2)).toBe('0.3')
  })

  it('[PBT] what is shown reads back as the same hold', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 600, noNaN: true }), (seconds) => {
        const hold = roundHold(seconds)
        expect(parseHold(formatSeconds(hold))).toBe(hold)
      }),
    )
  })
})
