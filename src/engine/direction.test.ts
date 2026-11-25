import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { pointAt, preparePath } from './path'
import { rawPose } from './pose'
import { cycleLengthMs, timelineAt } from './timeline'
import { makePath, pathArb } from './testHelpers'
import type { Path } from './types'

/** The same path drawn the other way round: points from the end, pauses mirrored, direction forward. */
function reversedPath(p: Path): Path {
  return {
    ...p,
    points: [...p.points].reverse(),
    pauses: p.pauses.map((q) => ({ ...q, at: 1 - q.at })),
    motion: { ...p.motion, direction: 'forward' },
  }
}

const tArb = fc.integer({ min: 0, max: 40000 })

describe('Direction (Spec 4)', () => {
  it('backward starts at the end of the path and ends at its start', () => {
    const p = makePath({ points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], motion: { direction: 'backward', speed: 50 } })
    const prepared = preparePath(p.points)
    expect(rawPose(p, prepared, 0, 0).x).toBeCloseTo(100, 9)
    expect(rawPose(p, prepared, 0, 60000).x).toBeCloseTo(0, 9)
  })

  it('[PBT] backward is exactly forward on the path drawn the other way round (position and facing)', () => {
    fc.assert(
      fc.property(pathArb, fc.integer({ min: 0, max: 3 }), tArb, (forward, i, t) => {
        const back: Path = { ...forward, motion: { ...forward.motion, direction: 'backward', faceDirection: true } }
        const other = reversedPath(back)
        const a = rawPose(back, preparePath(back.points), i, t)
        const b = rawPose(other, preparePath(other.points), i, t)
        expect(a.x).toBeCloseTo(b.x, 6)
        expect(a.y).toBeCloseTo(b.y, 6)
        expect(Math.cos(a.angle)).toBeCloseTo(Math.cos(b.angle), 6)
        expect(Math.sin(a.angle)).toBeCloseTo(Math.sin(b.angle), 6)
      }),
      { numRuns: 200 },
    )
  })

  it('[PBT] pauses hold at the same places on the path, and the cycle is just as long', () => {
    fc.assert(
      fc.property(pathArb, (forward) => {
        const back: Path = { ...forward, motion: { ...forward.motion, direction: 'backward' } }
        expect(cycleLengthMs(back)).toBe(cycleLengthMs(forward))
        const prepared = preparePath(back.points)
        const marks = forward.pauses.map((q) => pointAt(prepared, q.at))
        // sample the first lap; whenever the object stands still for 200 ms, it stands on a pause point (or an end)
        const lap = cycleLengthMs(back)
        for (let t = 0; t < lap; t += 97) {
          const f1 = timelineAt(back, 0, t).f
          const f2 = timelineAt(back, 0, t + 200).f
          // (the middle moment too: at a back-and-forth turn the object is at the same place before and after, but moving)
          const mid = timelineAt(back, 0, t + 100).f
          if (Math.abs(f1 - f2) < 1e-12 && Math.abs(f1 - mid) < 1e-12 && f1 > 1e-9 && f1 < 1 - 1e-9) {
            const here = pointAt(prepared, f1)
            expect(marks.some((m) => Math.hypot(m.x - here.x, m.y - here.y) < 1e-6)).toBe(true)
          }
        }
      }),
      { numRuns: 80 },
    )
  })

  it('[PBT] forward (absent or set) is unchanged', () => {
    fc.assert(
      fc.property(pathArb, fc.integer({ min: 0, max: 3 }), tArb, (p, i, t) => {
        const set: Path = { ...p, motion: { ...p.motion, direction: 'forward' } }
        const plain: Path = { ...p, motion: { ...p.motion } }
        delete plain.motion.direction
        expect(timelineAt(set, i, t)).toEqual(timelineAt(plain, i, t))
      }),
    )
  })
})
