import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { applyFeel } from './feels'
import { cycleLengthMs, fractionAtLapTime, lapLengthMs, movingTimeMs, normalizePauses, timelineAt } from './timeline'
import { makePath, motionArb, feelArb } from './testHelpers'
import type { Path, PausePoint, PauseOverride } from './types'

const M = 5100 // speed 50

const shared: PausePoint = {
  at: 0.5,
  seconds: 2,
  overrides: { star: { stops: false }, quick: { stops: true, seconds: 1 }, same: { stops: true } },
}
const path = makePath({ motion: { speed: 50 }, pauses: [shared], feel: 'glide' })

describe('per-object pauses (known values)', () => {
  it('stops every object by default, and the lap includes the pause', () => {
    expect(lapLengthMs(path)).toBe(M + 2000)
    expect(lapLengthMs(path, 'photo')).toBe(M + 2000)
    expect(lapLengthMs(path, 'unknown')).toBe(M + 2000)
  })

  it('an object that does not stop has a lap of moving time only', () => {
    expect(lapLengthMs(path, 'star')).toBe(M)
  })

  it('an object with its own seconds uses them', () => {
    expect(lapLengthMs(path, 'quick')).toBe(M + 1000)
    expect(lapLengthMs(path, 'same')).toBe(M + 2000) // stops: true with no seconds = the default
  })

  it('the default object holds at the pause point while the star passes it', () => {
    const during = M * 0.5 + 500
    expect(fractionAtLapTime(path, during)).toBe(0.5)
    expect(fractionAtLapTime(path, during, 'photo')).toBe(0.5)
    expect(fractionAtLapTime(path, during, 'star')).toBeGreaterThan(0.5)
    expect(fractionAtLapTime(path, during, 'star')).toBeCloseTo(applyFeel('glide', during / M))
  })

  it('the quick object holds for its own 1 s, not 2 s', () => {
    const start = M * 0.5
    expect(fractionAtLapTime(path, start + 900, 'quick')).toBe(0.5)
    expect(fractionAtLapTime(path, start + 1100, 'quick')).toBeGreaterThan(0.5)
    expect(fractionAtLapTime(path, start + 1100)).toBe(0.5) // the default object still holds
  })

  it('timelineAt gives each object its own path through time', () => {
    const t = M * 0.5 + 500
    expect(timelineAt(path, 0, t, 'photo').f).toBe(0.5)
    expect(timelineAt(path, 0, t, 'star').f).toBeGreaterThan(0.5)
  })

  it('without an object id the point stops everyone (same as before)', () => {
    expect(timelineAt(path, 0, M * 0.5 + 500).f).toBe(0.5)
  })

  it('ignores an override with negative seconds (counts as 0)', () => {
    const p = makePath({ pauses: [{ at: 0.5, seconds: 2, overrides: { a: { stops: true, seconds: -3 } } }] })
    expect(lapLengthMs(p, 'a')).toBe(M)
  })

  it('only matches an id as an own key (constructor, toString and __proto__ are safe)', () => {
    for (const id of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) {
      expect(lapLengthMs(path, id)).toBe(M + 2000)
    }
    const odd = makePath({ pauses: [{ at: 0.5, seconds: 2, overrides: Object.fromEntries([['__proto__', { stops: false }]]) }] })
    expect(lapLengthMs(odd, '__proto__')).toBe(M) // a real own key with that name is an override like any other
    expect(lapLengthMs(odd, 'constructor')).toBe(M + 2000)
  })

  it('merges two pauses at the same place for each object on its own', () => {
    const p = makePath({
      pauses: [
        { at: 0.5, seconds: 1, overrides: { star: { stops: false } } },
        { at: 0.5, seconds: 1 },
      ],
    })
    expect(lapLengthMs(p, 'star')).toBe(M + 1000)
    expect(lapLengthMs(p, 'photo')).toBe(M + 2000)
    expect(normalizePauses(p.pauses, 'star')).toEqual([{ at: 0.5, ms: 1000 }])
  })

  it('a path where nobody stops has no pauses at all', () => {
    const p = makePath({ pauses: [{ at: 0.3, seconds: 2, overrides: { a: { stops: false } } }] })
    expect(normalizePauses(p.pauses, 'a')).toEqual([])
  })

  it('ping-pong cycles are two laps of that object', () => {
    const p = makePath({ motion: { speed: 50, loop: true, reverse: true }, pauses: [shared] })
    expect(cycleLengthMs(p, 'photo')).toBe(2 * (M + 2000))
    expect(cycleLengthMs(p, 'star')).toBe(2 * M)
  })

  it('keeps the head start: a train member ahead reaches the stop first, or passes it', () => {
    const spaced = makePath({ motion: { speed: 50, spacing: 20 }, pauses: [shared] })
    // slot 1 runs 1020 ms ahead
    expect(timelineAt(spaced, 1, M * 0.5 - 1020 + 100, 'photo').f).toBe(0.5)
    expect(timelineAt(spaced, 1, M * 0.5 - 1020 + 100, 'star').f).toBeGreaterThan(0.5)
  })
})

// --- property tests -------------------------------------------------------------------------

const ids = ['a', 'b', 'c']
const overrideArb: fc.Arbitrary<PauseOverride> = fc.record({
  stops: fc.boolean(),
  seconds: fc.option(fc.integer({ min: 0, max: 6 }).map((n) => n / 2), { nil: undefined }),
})
const overridesArb = fc.dictionary(fc.constantFrom(...ids), overrideArb)
const pauseArb: fc.Arbitrary<PausePoint> = fc.record({
  at: fc.integer({ min: 0, max: 20 }).map((n) => n / 20),
  seconds: fc.integer({ min: 1, max: 6 }).map((n) => n / 2),
  overrides: fc.option(overridesArb, { nil: undefined }),
})
const pathArb: fc.Arbitrary<Path> = fc
  .record({ motion: motionArb, pauses: fc.array(pauseArb, { maxLength: 4 }), feel: feelArb })
  .map(({ motion, pauses, feel }) => makePath({ motion, pauses, feel }))

const time = fc.integer({ min: 0, max: 120000 })
const slot = fc.integer({ min: 0, max: 5 })
const anyId = fc.constantFrom('a', 'b', 'c', 'z', 'me')

function stripOverrides(p: Path): Path {
  return { ...p, pauses: p.pauses.map(({ at, seconds }) => ({ at, seconds })) }
}

function withOverrideFor(p: Path, id: string, o: PauseOverride): Path {
  return { ...p, pauses: p.pauses.map((x) => ({ ...x, overrides: { [id]: o } })) }
}

describe('per-object pauses (properties)', () => {
  it('[PBT] an object with no override behaves exactly as before', () => {
    fc.assert(
      fc.property(pathArb, time, slot, (p, t, i) => {
        const plain = stripOverrides(p)
        // "me" is never named in any override, and the no-id call is the old API.
        return (
          JSON.stringify(timelineAt(p, i, t, 'me')) === JSON.stringify(timelineAt(plain, i, t)) &&
          JSON.stringify(timelineAt(p, i, t)) === JSON.stringify(timelineAt(plain, i, t)) &&
          lapLengthMs(p, 'me') === lapLengthMs(plain)
        )
      }),
    )
  })

  it('[PBT] "stops: true" with no seconds is the same as no override', () => {
    fc.assert(
      fc.property(pathArb, time, slot, anyId, (p, t, i, id) => {
        const same = withOverrideFor(p, id, { stops: true })
        return JSON.stringify(timelineAt(same, i, t, id)) === JSON.stringify(timelineAt(stripOverrides(p), i, t))
      }),
    )
  })

  it('[PBT] an object marked "does not stop" passes every point without holding (same motion as no pauses)', () => {
    fc.assert(
      fc.property(pathArb, time, slot, anyId, (p, t, i, id) => {
        const passing = withOverrideFor(p, id, { stops: false })
        const noPauses: Path = { ...p, pauses: [] }
        const a = timelineAt(passing, i, t, id)
        const b = timelineAt(noPauses, i, t)
        return a.f === b.f && a.backward === b.backward && lapLengthMs(passing, id) === lapLengthMs(noPauses)
      }),
    )
  })

  it('[PBT] each object\'s lap = moving time + its own pauses', () => {
    fc.assert(
      fc.property(pathArb, anyId, (p, id) => {
        const own = p.pauses.reduce((sum, x) => {
          const o = x.overrides && Object.prototype.hasOwnProperty.call(x.overrides, id) ? x.overrides[id] : undefined
          const seconds = !o ? x.seconds : o.stops ? (o.seconds ?? x.seconds) : 0
          return sum + seconds * 1000
        }, 0)
        const lap = lapLengthMs(p, id)
        return Math.abs(lap - (movingTimeMs(p.motion.speed) + own)) < 1e-6 && fractionAtLapTime(p, lap, id) === 1 && fractionAtLapTime(p, 0, id) === 0
      }),
    )
  })

  it('[PBT] during an object\'s own pause it holds still, for its own number of seconds', () => {
    fc.assert(
      fc.property(pathArb, anyId, fc.nat(), fc.double({ min: 0, max: 0.99, noNaN: true }), (p, id, pick, r) => {
        const stops = normalizePauses(p.pauses, id)
        fc.pre(stops.length > 0)
        const k = pick % stops.length
        const before = stops.slice(0, k).reduce((s, x) => s + x.ms, 0)
        const start = movingTimeMs(p.motion.speed) * stops[k].at + before
        const u = start + 1e-6 + r * (stops[k].ms - 2e-6)
        return Math.abs(fractionAtLapTime(p, u, id) - stops[k].at) < 1e-9
      }),
    )
  })

  it('[PBT] one object\'s override never changes another object', () => {
    fc.assert(
      fc.property(pathArb, time, slot, (p, t, i) => {
        const withoutB: Path = { ...p, pauses: p.pauses.map((x) => ({ ...x, overrides: x.overrides && Object.fromEntries(Object.entries(x.overrides).filter(([k]) => k !== 'b')) })) }
        return JSON.stringify(timelineAt(p, i, t, 'a')) === JSON.stringify(timelineAt(withoutB, i, t, 'a'))
      }),
    )
  })

  it('[PBT] with loop on, each object repeats after its own cycle', () => {
    fc.assert(
      fc.property(pathArb, time, slot, anyId, (p, t, i, id) => {
        const looped: Path = { ...p, motion: { ...p.motion, loop: true } }
        const cycle = cycleLengthMs(looped, id)
        const a = timelineAt(looped, i, t, id)
        const b = timelineAt(looped, i, t + cycle, id)
        const onSeam = Math.abs(Math.abs(a.state.u - b.state.u) - a.state.lapMs) < 1e-6
        return onSeam || Math.abs(a.f - b.f) < 1e-6
      }),
    )
  })
})
