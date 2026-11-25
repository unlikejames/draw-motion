// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, describe, expect, it, vi } from 'vitest'
import editorCss from './editor.css?raw'
import { BottomBar } from './BottomBar'
import { figma } from './figma'
import { SPIN_DEG_PER_SEC, SPIN_EASE_MS, SPIN_STOP_BELOW, stepSpin } from './useReelSpin'
import type { SpinState } from './useReelSpin'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { makeSampleScene } from './sampleScene'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function setup() {
  const store = createEditorStore(makeSampleScene())
  const view = render(
    <EditorStoreProvider store={store}>
      <BottomBar />
    </EditorStoreProvider>,
  )
  const spinners = Array.from(view.container.querySelectorAll<HTMLElement>('.dm-reel__spin'))
  return { store, view, spinners }
}

/** The angle written on a web layer, in degrees (0 when nothing was written). */
const angleOf = (el: HTMLElement | undefined) => Number(/rotate\(([-\d.e]+)deg\)/.exec(el?.style.transform ?? '')?.[1] ?? 0)

describe('reels: only the web turns', () => {
  it('splits each reel into a still wood layer and a turning web layer, using the Figma pictures', () => {
    const { view, spinners } = setup()
    expect(spinners).toHaveLength(2)
    for (const spin of spinners) {
      const inside = Array.from(spin.querySelectorAll('img')).map((i) => i.getAttribute('src'))
      expect(inside).toEqual([figma.reel.web, figma.reel.webSmall])
    }
    for (const reel of Array.from(view.container.querySelectorAll('.dm-reel'))) {
      for (const still of ['.dm-reel__hollow', '.dm-reel__ring', '.dm-reel__twig']) {
        const el = reel.querySelector(still)
        expect(el).not.toBeNull()
        expect(el?.closest('.dm-reel__spin')).toBeNull()
        expect(el?.getAttribute('style') ?? '').not.toContain('rotate')
      }
    }
  })

  it('the old whole-reel animation is gone from the stylesheet', () => {
    expect(editorCss).not.toMatch(/@keyframes dm-spin/)
    expect(editorCss).toMatch(/\.dm-reel__spin\s*{[^}]*transform-origin:\s*36px 36px/)
  })
})

describe('reels: ease to a stop and back up', () => {
  it('stepSpin: the speed eases toward the target and never overshoots', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), fc.constantFrom<0 | 1>(0, 1), fc.integer({ min: 1, max: 250 }), (speed, target, dt) => {
        const next = stepSpin({ angle: 0, speed }, target, dt)
        expect(next.speed >= 0 && next.speed <= 1).toBe(true)
        if (target === 0) expect(next.speed).toBeLessThanOrEqual(speed)
        else expect(next.speed).toBeGreaterThanOrEqual(speed)
        expect(next.angle >= 0 && next.angle < 360).toBe(true)
      }),
    )
  })

  it('stepSpin: from full speed it is still turning after half a second and stopped within about a second', () => {
    let state: SpinState = { angle: 0, speed: 1 }
    let stoppedAt = -1
    for (let ms = 16; ms <= 1500; ms += 16) {
      state = stepSpin(state, 0, 16)
      if (ms === 496) expect(state.speed).toBeGreaterThan(0.05)
      if (state.speed === 0 && stoppedAt < 0) stoppedAt = ms
    }
    expect(stoppedAt).toBeGreaterThan(500)
    expect(stoppedAt).toBeLessThanOrEqual(1100)
    expect(SPIN_EASE_MS).toBe(200)
    expect(SPIN_STOP_BELOW).toBeGreaterThan(0)
  })

  it('stepSpin: the same total time gives the same stop at any frame rate (within a hair)', () => {
    const run = (dt: number) => {
      let s: SpinState = { angle: 0, speed: 1 }
      for (let t = 0; t < 400; t += dt) s = stepSpin(s, 0, dt)
      return s.speed
    }
    expect(Math.abs(run(8) - run(20))).toBeLessThan(0.01)
  })

  it('stepSpin: a still reel eases up to full speed, and full speed turns SPIN_DEG_PER_SEC degrees a second', () => {
    expect(SPIN_DEG_PER_SEC).toBe(180) // one full turn in 2 seconds
    expect(360 / SPIN_DEG_PER_SEC).toBe(2)
    expect(SPIN_EASE_MS).toBe(200)
    let s: SpinState = { angle: 0, speed: 0 }
    for (let k = 0; k < 120; k++) s = stepSpin(s, 1, 16)
    expect(s.speed).toBe(1)
    const before = s.angle
    s = stepSpin(s, 1, 100)
    expect((s.angle - before + 360) % 360).toBeCloseTo((SPIN_DEG_PER_SEC * 100) / 1000, 5)
  })

  it('in the editor: playing turns the web, Pause coasts for a moment and then stops, Play eases it up again', () => {
    vi.useFakeTimers()
    const { store, spinners } = setup()
    const left = spinners[0]
    act(() => void vi.advanceTimersByTime(1000))
    const turning = angleOf(left)
    expect(turning).toBeGreaterThan(0)

    act(() => store.getState().setPlaying(false))
    act(() => void vi.advanceTimersByTime(250))
    const coasting = angleOf(left)
    expect(coasting).toBeGreaterThan(turning) // still moving: not an abrupt stop
    act(() => void vi.advanceTimersByTime(2000))
    const stopped = angleOf(left)
    expect(stopped).toBeGreaterThan(coasting)
    act(() => void vi.advanceTimersByTime(1000))
    expect(angleOf(left)).toBe(stopped) // and now it stays put

    act(() => store.getState().setPlaying(true))
    act(() => void vi.advanceTimersByTime(100))
    const slow = angleOf(left) - stopped
    act(() => void vi.advanceTimersByTime(2000))
    const afterRamp = angleOf(left)
    expect(slow).toBeGreaterThan(0)
    expect(slow).toBeLessThan((SPIN_DEG_PER_SEC * 100) / 1000) // slower than full speed at first
    expect(afterRamp).not.toBe(stopped)
  })

  it('the wood never moves: no wood layer gets a transform while the web turns', () => {
    vi.useFakeTimers()
    const { view } = setup()
    act(() => void vi.advanceTimersByTime(800))
    for (const sel of ['.dm-reel__hollow', '.dm-reel__ring', '.dm-reel__twig', '.dm-reel']) {
      for (const el of Array.from(view.container.querySelectorAll<HTMLElement>(sel))) expect(el.style.transform).toBe('')
    }
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
  })
})

describe('reels: reduced motion', () => {
  it('does not turn at all when the system asks for reduced motion', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('prefers-reduced-motion'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }))
    const { spinners } = setup()
    act(() => void vi.advanceTimersByTime(2000))
    for (const spin of spinners) expect(spin.style.transform).toBe('')
  })

  it('the stylesheet also switches the turn off for reduced motion', () => {
    expect(editorCss).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-reel__spin\s*{[^}]*transform:\s*none !important/)
  })
})
