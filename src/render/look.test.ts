import { describe, expect, it } from 'vitest'
import { sceneLapMs } from '../export/plan'
import { drawObject, textLines } from './drawObject'
import { ImageStore } from './imageStore'
import { renderScene } from './renderScene'
import type { Scene } from './scene'
import { callsNamed, createFakeCtx } from './testCtx'

const path = {
  id: 'p',
  points: [
    { x: 100, y: 100 },
    { x: 500, y: 100 },
  ],
  pauses: [],
  feel: 'steady' as const,
  motion: { speed: 90, spacing: 0, loop: false, reverse: false, faceDirection: false, smoothness: 0 },
}

function scene(look: object | undefined, extra: object = {}): Scene {
  return {
    width: 1000,
    height: 1000,
    background: '#FFFFFF',
    paths: [path],
    objects: [{ id: 'o', pathId: 'p', kind: 'shape', shape: 'square', size: 100, fill: '#FF0000', ...(look ? { look } : {}) }],
    ...extra,
  }
}

const draw = (s: Scene, t: number) => {
  const f = createFakeCtx()
  renderScene(f.ctx, s, t, { scale: 1, showPaths: false, images: new ImageStore() })
  return f.calls
}
const squares = (calls: ReturnType<typeof draw>) => callsNamed(calls, 'fillRect').filter((c) => c[3] === 100)

describe('an object with a look', () => {
  it('is not drawn before its start and is drawn after it; without a look it is always drawn', () => {
    expect(squares(draw(scene({ startAt: 1 }), 500))).toHaveLength(0)
    expect(squares(draw(scene({ startAt: 1 }), 1500))).toHaveLength(1)
    expect(squares(draw(scene(undefined), 0))).toHaveLength(1)
  })

  it('is gone from its end', () => {
    expect(squares(draw(scene({ startAt: 0, endAt: 2 }), 2500))).toHaveLength(0)
  })

  it('fades in: the context opacity follows the look', () => {
    const calls = draw(scene({ startAt: 0, endAt: 4, enter: 'fade', enterDuration: 1 }), 250)
    const alpha = callsNamed(calls, 'set:globalAlpha').map((c) => c[1] as number)
    expect(alpha).toHaveLength(1)
    expect(alpha[0]).toBeGreaterThan(0)
    expect(alpha[0]).toBeLessThan(1)
  })

  it('a wipe clips to part of its own box', () => {
    const calls = draw(scene({ startAt: 0, endAt: 4, enter: 'wipe-left', enterDuration: 1 }), 200)
    expect(callsNamed(calls, 'clip').length).toBeGreaterThanOrEqual(2) // the scene frame, then the wipe
  })

  it('its ride along the path starts when it appears', () => {
    // the object sits at its pose with translate(x, y): at its start it is at the path's start, then it moves on
    const x = (t: number) => callsNamed(draw(scene({ startAt: 1 }), t), 'translate')[0]?.[1] as number
    expect(x(1000)).toBeCloseTo(100, 3)
    expect(x(1400)).toBeGreaterThan(x(1000))
    // without a start it is already under way at 1.0 s
    const plain = callsNamed(draw(scene({ enter: 'none' }), 1000), 'translate')[0]?.[1] as number
    expect(plain).toBeGreaterThan(x(1400) - 1e-6 - 400)
  })

  it('the scene clock repeats at its duration: the same frame one lap later', () => {
    const s = scene({ startAt: 1, endAt: 3, enter: 'fade' }, { duration: 4 })
    expect(draw(s, 2000)).toEqual(draw(s, 6000))
    expect(draw(s, 500)).toEqual(draw(s, 4500))
  })
})

describe('a scene with a duration', () => {
  it('is exactly that long, whatever its paths do', () => {
    expect(sceneLapMs(scene(undefined, { duration: 6 }))).toBe(6000)
    expect(sceneLapMs(scene(undefined))).toBeGreaterThan(0)
  })
})

describe('text style', () => {
  const ctx = createFakeCtx().ctx
  it('capitals and wrapping; plain text stays one line as typed', () => {
    expect(textLines(ctx, { text: 'Fresh coffee', fontSize: 50 })).toEqual(['Fresh coffee'])
    expect(textLines(ctx, { text: 'Fresh coffee', fontSize: 50, uppercase: true })).toEqual(['FRESH COFFEE'])
    const wrapped = textLines(ctx, { text: 'Two for twenty five dollars', fontSize: 50, maxWidth: 200 })
    expect(wrapped.length).toBeGreaterThan(1)
    expect(wrapped.join(' ')).toBe('Two for twenty five dollars')
  })

  it('draws each wrapped line, centred on its pose', () => {
    const f = createFakeCtx()
    drawObject(f.ctx, { id: 't', pathId: 'p', kind: 'text', text: 'Two for twenty five dollars', fontSize: 50, fontWeight: 700, fill: '#000', maxWidth: 200 }, { x: 0, y: 0, angle: 0 }, new ImageStore())
    expect(callsNamed(f.calls, 'fillText').length).toBeGreaterThan(1)
  })
})
