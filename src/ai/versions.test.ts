import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { CONTEXT_LIMIT, contextFor, describeScene } from './sceneContext'
import { openStage, nextNumber, shownVersion, stageReducer } from './versions'
import type { Stage, StageAction } from './versions'
import { buildFromPlan } from './buildFromPlan'
import { samplePlan } from './testPlan'
import type { Scene } from '../render/scene'

const scene = (name: string): Scene => ({ width: 1080, height: 1920, background: name, paths: [], objects: [] })
const a = scene('#111111')
const b = scene('#222222')
const c = scene('#333333')

describe('the versions of the stage', () => {
  it('opens with the scene as version 1, shown, nothing being made', () => {
    const s = openStage(a)
    expect(s.versions.map((v) => v.n)).toEqual([1])
    expect(shownVersion(s).scene).toBe(a)
    expect(s.making).toBeNull()
  })

  it('asking starts version 2; its answer adds it, shows it and ends the wait', () => {
    let s = openStage(a)
    s = stageReducer(s, { kind: 'ask', asked: 'Make it slower' })
    expect(s.making).toEqual({ n: 2, asked: 'Make it slower' })
    s = stageReducer(s, { kind: 'arrive', scene: b })
    expect(s.versions.map((v) => v.n)).toEqual([1, 2])
    expect(s.versions[1]).toMatchObject({ n: 2, asked: 'Make it slower', scene: b })
    expect(s.shown).toBe(2)
    expect(s.making).toBeNull()
  })

  it('Cancel (or Stop) drops the wait, keeps every version, and a late answer is ignored', () => {
    let s = stageReducer(openStage(a), { kind: 'ask', asked: 'x' })
    s = stageReducer(s, { kind: 'cancel' })
    expect(s.making).toBeNull()
    expect(s.versions).toHaveLength(1)
    expect(stageReducer(s, { kind: 'arrive', scene: b })).toBe(s)
  })

  it('only one version is made at a time; clicking a version shows it (not while one is being made)', () => {
    let s = stageReducer(openStage(a), { kind: 'ask', asked: 'one' })
    expect(stageReducer(s, { kind: 'ask', asked: 'two' })).toBe(s)
    expect(stageReducer(s, { kind: 'show', n: 1 })).toBe(s)
    s = stageReducer(s, { kind: 'arrive', scene: b })
    s = stageReducer(s, { kind: 'show', n: 1 })
    expect(s.shown).toBe(1)
    expect(stageReducer(s, { kind: 'show', n: 9 })).toBe(s)
  })

  it('the next version after a cancel gets the same number again, then 3 after that', () => {
    let s = stageReducer(openStage(a), { kind: 'ask', asked: 'one' })
    s = stageReducer(s, { kind: 'cancel' })
    s = stageReducer(s, { kind: 'ask', asked: 'two' })
    s = stageReducer(s, { kind: 'arrive', scene: b })
    s = stageReducer(s, { kind: 'ask', asked: 'three' })
    s = stageReducer(s, { kind: 'arrive', scene: c })
    expect(s.versions.map((v) => v.n)).toEqual([1, 2, 3])
    expect(nextNumber(s)).toBe(4)
  })

  it('[PBT] whatever happens, version 1 stays, numbers are unique and in order, and the shown one exists', () => {
    const action: fc.Arbitrary<StageAction> = fc.oneof(
      fc.string({ maxLength: 20 }).map((asked) => ({ kind: 'ask' as const, asked })),
      fc.constantFrom(a, b, c).map((scene) => ({ kind: 'arrive' as const, scene })),
      fc.constant({ kind: 'cancel' as const }),
      fc.integer({ min: 0, max: 6 }).map((n) => ({ kind: 'show' as const, n })),
    )
    fc.assert(
      fc.property(fc.array(action, { maxLength: 40 }), (actions) => {
        let s: Stage = openStage(a)
        for (const act of actions) {
          const before = s.versions
          s = stageReducer(s, act)
          // earlier versions are never changed or lost
          expect(s.versions.slice(0, before.length)).toEqual(before)
        }
        const ns = s.versions.map((v) => v.n)
        expect(ns[0]).toBe(1)
        expect(new Set(ns).size).toBe(ns.length)
        expect(ns).toEqual([...ns].sort((x, y) => x - y))
        expect(ns).toContain(s.shown)
        if (s.making) expect(s.making.n).toBe(nextNumber(s))
      }),
      { numRuns: 200 },
    )
  })
})

describe('the context sent for a change', () => {
  it('a version from a plan sends its plan; any other scene is described in words, without any picture', () => {
    const planned = openStage(buildFromPlan(samplePlan), samplePlan)
    const sent = contextFor(shownVersion(planned))
    expect(JSON.parse(sent)).toEqual(samplePlan)
    const words = describeScene(buildFromPlan(samplePlan, { photo: { imageId: 'p', width: 800, height: 600, fileName: 'shoe.png' } }))
    expect(words).toMatch(/1080 by 1920 pixels, 6 seconds long/)
    expect(words).toContain('“20% off”')
    expect(words).toMatch(/photo of the seller's/)
    expect(words).not.toMatch(/data:|blob:|base64/)
    expect(contextFor(shownVersion(openStage(buildFromPlan(samplePlan))))).toBe(describeScene(buildFromPlan(samplePlan)))
  })

  it('never longer than the limit', () => {
    const big = { ...samplePlan, objects: Array.from({ length: 400 }, () => samplePlan.objects[0]!) }
    expect(contextFor(shownVersion(openStage(buildFromPlan(samplePlan), big))).length).toBeLessThanOrEqual(CONTEXT_LIMIT)
  })
})
