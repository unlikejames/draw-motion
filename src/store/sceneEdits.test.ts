import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { clampSeconds, setBackgroundColour, setBackgroundKind, setDuration, setGradientAngle, setSceneLoop, sceneLoops } from './sceneEdits'
import { makeTestScene } from './testScene'

describe('scene edits', () => {
  it('[PBT] the length is always 3-10 s on a half second', () => {
    fc.assert(fc.property(fc.double({ noNaN: true, min: -50, max: 50 }), (v) => {
      const s = clampSeconds(v)
      return s >= 3 && s <= 10 && Number.isInteger(s * 2)
    }))
  })
  it('duration and loop', () => {
    const scene = makeTestScene()
    expect(setDuration(7.2)(scene).duration).toBe(7)
    expect(sceneLoops(setSceneLoop(true)(scene))).toBe(true)
    expect(sceneLoops(setSceneLoop(false)(setSceneLoop(true)(scene)))).toBe(false)
    expect(setSceneLoop(false)(scene)).toBe(scene)
  })
  it('colour to gradient and back keeps the first colour; the angle snaps to 15', () => {
    const scene = { ...makeTestScene(), background: '#112233' }
    const g = setBackgroundKind('gradient')(scene)
    expect(g.background).toMatchObject({ kind: 'linear', from: '#112233', angle: 180 })
    expect(setGradientAngle(97)(g).background).toMatchObject({ angle: 90 })
    expect(setGradientAngle(999)(g).background).toMatchObject({ angle: 345 })
    expect(setBackgroundColour('to', '#FFFFFF')(g).background).toMatchObject({ to: '#FFFFFF' })
    expect(setBackgroundKind('colour')(g).background).toBe('#112233')
  })
})
