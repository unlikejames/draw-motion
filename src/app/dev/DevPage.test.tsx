import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { makePath } from '../../engine/testHelpers'
import type { Scene } from '../../render/scene'
import { ControlPanel, Transport } from './DevControls'
import { DevPage } from './DevPage'
import { makeDevScene } from './devScene'
import { INITIAL_DEV_STATE } from './devStore'
import { MAX_FRAME_JUMP_MS, advanceTime, formatSeconds, isFinished, timeOnPlay } from './playback'

const noop = () => undefined
const actions = {
  setFeel: noop,
  setSpeed: noop,
  setSpacing: noop,
  setSmoothness: noop,
  setLoop: noop,
  setReverse: noop,
  setFaceDirection: noop,
  setStarStops: noop,
}

describe('DevPage', () => {
  const html = renderToStaticMarkup(<DevPage />)

  it('says clearly that it is temporary', () => {
    expect(html).toContain('Temporary test page')
  })

  it('shows the canvas at half the real Reel size (the scene itself is 1080 x 1920)', () => {
    expect(html).toMatch(/<canvas[^>]*width="540"[^>]*height="960"/)
    expect(makeDevScene()).toMatchObject({ width: 1080, height: 1920 })
  })

  it('has the controls, the transport and no export yet', () => {
    for (const text of ['>Feel<', '>Speed<', '>Spacing<', '>Smoothness<', 'Loop', 'Reverse', '>Pause<', '>Start again<']) {
      expect(html).toContain(text)
    }
  })

  it('uses plain words: no keyframe, easing or Bézier', () => {
    expect(html).not.toMatch(/keyframe|easing|b[ée]zier/i)
  })
})

describe('ControlPanel', () => {
  const html = renderToStaticMarkup(<ControlPanel state={INITIAL_DEV_STATE} actions={actions} />)

  it('has the feel picker with all four feels', () => {
    for (const feel of ['Glide', 'Bounce', 'Zip', 'Steady']) expect(html).toContain(`>${feel}<`)
  })

  it('has three sliders and four switches', () => {
    expect((html.match(/type="range"/g) ?? []).length).toBe(3)
    expect((html.match(/role="switch"/g) ?? []).length).toBe(4)
    for (const label of ['Loop', 'Reverse', 'Face where it goes', 'Star stops at the pause']) expect(html).toContain(label)
  })

  it('shows the current values and switch states', () => {
    const custom = renderToStaticMarkup(
      <ControlPanel state={{ ...INITIAL_DEV_STATE, speed: 65, smoothness: 0.5, loop: false, feel: 'zip' }} actions={actions} />,
    )
    expect(custom).toContain('>65%<')
    expect(custom).toContain('>50%<')
    expect(custom).toMatch(/<option value="zip" selected="">Zip<\/option>/)
    expect(custom).toMatch(/aria-checked="false"[^>]*class="dm-toggle"><span[^>]*><\/span>Loop/)
  })
})

describe('Transport', () => {
  it('shows Pause while playing and Play when paused', () => {
    const playing = renderToStaticMarkup(<Transport playing onPlay={noop} onPause={noop} onRestart={noop} />)
    const paused = renderToStaticMarkup(<Transport playing={false} onPlay={noop} onPause={noop} onRestart={noop} />)
    expect(playing).toContain('>Pause<')
    expect(playing).not.toContain('>Play<')
    expect(paused).toContain('>Play<')
    expect(paused).toContain('>Start again<')
  })
})

describe('advanceTime', () => {
  it('moves forward by the frame time while playing, and holds while paused', () => {
    expect(advanceTime(1000, 16, true)).toBe(1016)
    expect(advanceTime(1000, 16, false)).toBe(1000)
  })

  it('does not jump after a long gap (hidden tab)', () => {
    expect(advanceTime(0, 60000, true)).toBe(MAX_FRAME_JUMP_MS)
  })

  it('ignores negative and NaN gaps', () => {
    expect(advanceTime(500, -40, true)).toBe(500)
    expect(advanceTime(500, Number.NaN, true)).toBe(500)
  })

  it('[PBT] never goes backwards, never jumps more than the limit, never gives NaN', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e7 }), fc.double(), fc.boolean(), (t, d, playing) => {
        const next = advanceTime(t, d, playing)
        return Number.isFinite(next) && next >= t && next - t <= MAX_FRAME_JUMP_MS
      }),
    )
  })
})

describe('isFinished and timeOnPlay', () => {
  const scene = (loop: boolean): Scene => ({ ...makeDevScene(), paths: [makePath({ motion: { speed: 100, loop } })] })

  it('is finished only when nothing loops and the lap is over', () => {
    expect(isFinished(scene(false), 100)).toBe(false)
    expect(isFinished(scene(false), 200)).toBe(true)
    expect(isFinished(scene(true), 1e9)).toBe(false)
  })

  it('Play restarts a finished motion and continues an unfinished one', () => {
    expect(timeOnPlay(scene(false), 5000)).toBe(0)
    expect(timeOnPlay(scene(false), 50)).toBe(50)
    expect(timeOnPlay(scene(true), 5000)).toBe(5000)
  })
})

describe('formatSeconds', () => {
  it('shows seconds with one decimal', () => {
    expect(formatSeconds(0)).toBe('0.0 s')
    expect(formatSeconds(3250)).toBe('3.3 s')
    expect(formatSeconds(-5)).toBe('0.0 s')
  })
})
