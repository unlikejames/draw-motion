// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NightSky } from './NightSky'
import fc from 'fast-check'
import { createFakeCtx } from '../../render/testCtx'
import { FLIGHT_MS, SHOWER_COUNT, SHOWER_GAP_MIN_MS, SHOWER_GAP_SPREAD_MS, flightTrack, rectsTouch, showerFirstDelayMs, showerGapMs } from './shootingStar'
import type { Rect } from './shootingStar'
import skyCss from '../editor.css?raw'

interface Flight {
  at: number
  frames: { transform: string; opacity: number; offset: number }[]
  options: { duration: number }
  cancelled: boolean
}

let flights: Flight[] = []

function fakeAnimate(this: HTMLElement, frames: Flight['frames'], options: Flight['options']) {
  const flight: Flight = { at: Date.now(), frames, options, cancelled: false }
  flights.push(flight)
  return { cancel: () => (flight.cancelled = true) } as unknown as Animation
}

function setReducedMotion(on: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: on && query.includes('prefers-reduced-motion'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }))
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.useFakeTimers()
  flights = []
  setReducedMotion(false)
  HTMLElement.prototype.animate = fakeAnimate as never
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  // jsdom has no animate: remove ours
  delete (HTMLElement.prototype as { animate?: unknown }).animate
})

const start = () => Date.now()

describe('the night sky', () => {
  it('is decoration only: hidden from screen readers, pictures with no text, no canvas', () => {
    const { container } = render(<NightSky />)
    const sky = container.querySelector('.dm-sky') as HTMLElement
    expect(sky.getAttribute('aria-hidden')).toBe('true')
    for (const img of Array.from(sky.querySelectorAll('img'))) expect(img.getAttribute('alt')).toBe('')
    expect(sky.querySelector('canvas')).toBeNull()
    expect(sky.textContent).toBe('')
    expect(skyCss).toMatch(/\.dm-sky\s*{[^}]*pointer-events:\s*none/)
  })
})

describe('the shooting stars', () => {
  it('the first star shoots as soon as the editor opens, then 7 s, 5 s, 7 s, 5 s between starts', () => {
    const t0 = start()
    render(<NightSky random={() => 0.5} />)
    act(() => void vi.advanceTimersByTime(0))
    expect(flights.map((f) => f.at - t0)).toEqual([0])
    act(() => void vi.advanceTimersByTime(30_000))
    expect(flights.map((f) => f.at - t0)).toEqual([0, 7000, 12000, 19000, 24000, 31000].filter((t) => t <= 30_000))
  })

  it('every flight lasts about 0.8 s and fades out to nothing', () => {
    render(<NightSky random={() => 0.5} />)
    act(() => void vi.advanceTimersByTime(0))
    expect(flights[0]?.options.duration).toBe(FLIGHT_MS)
    expect(flights[0]?.frames[flights[0].frames.length - 1]?.opacity).toBe(0)
  })

  it('the start point changes each time', () => {
    let n = 1
    const random = () => ((n = (n * 16807) % 2147483647), n / 2147483647)
    render(<NightSky random={random} />)
    act(() => void vi.advanceTimersByTime(40_000))
    const starts = new Set(flights.map((f) => f.frames[0]?.transform))
    expect(flights.length).toBeGreaterThanOrEqual(5)
    expect(starts.size).toBe(flights.length)
  })

  it('never flies over what getObstacles names: every flight is clear of it', () => {
    const wall: Rect = { left: 500, top: 0, right: 940, bottom: 280 } // a block of the middle of the sky
    let n = 7
    const random = () => ((n = (n * 16807) % 2147483647), n / 2147483647)
    render(<NightSky random={random} getObstacles={() => [wall]} />)
    act(() => void vi.advanceTimersByTime(40_000))
    expect(flights.length).toBeGreaterThan(0)
    for (const f of flights) {
      const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(f.frames[0]?.transform ?? '')
      const head = { x: Number(m?.[1]) + 130, y: Number(m?.[2]) + 4 }
      expect(head.y).toBe(0)
      expect(flightTrack(head).some((box) => rectsTouch(box, wall))).toBe(false)
    }
  })

  it('skips a star (and keeps the rhythm) when no start point is clear', () => {
    const t0 = start()
    render(<NightSky random={() => 0.5} getObstacles={() => [{ left: -9999, top: -9999, right: 99999, bottom: 99999 }]} />)
    act(() => void vi.advanceTimersByTime(30_000))
    expect(flights).toHaveLength(0)
    expect(start() - t0).toBe(30_000)
  })

  it('is off for a user who prefers reduced motion: no star at all', () => {
    setReducedMotion(true)
    render(<NightSky random={() => 0.5} />)
    act(() => void vi.advanceTimersByTime(60_000))
    expect(flights).toHaveLength(0)
    expect(skyCss).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-sky__star\s*{[^}]*display:\s*none/)
  })

  it('pauses while the tab is hidden, and goes on with the rest of the wait when it is back', () => {
    const t0 = start()
    render(<NightSky random={() => 0.5} />)
    act(() => void vi.advanceTimersByTime(0)) // the first star
    act(() => void vi.advanceTimersByTime(3000))
    act(() => setHidden(true))
    act(() => void vi.advanceTimersByTime(60_000)) // a long time hidden: no star
    expect(flights).toHaveLength(1)
    act(() => setHidden(false))
    // 7 s wait, 3 s of it done: 4 s are left
    act(() => void vi.advanceTimersByTime(3999))
    expect(flights).toHaveLength(1)
    act(() => void vi.advanceTimersByTime(1))
    expect(flights).toHaveLength(2)
    expect(flights[1] && flights[1].at - t0).toBe(3000 + 60_000 + 4000)
  })

  it('stops for good when the editor closes: no timers left', () => {
    const view = render(<NightSky random={() => 0.5} />)
    act(() => void vi.advanceTimersByTime(0))
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
    expect(flights[0]?.cancelled).toBe(true)
  })

  it('the start screen shower: three stars, staggered 0, 1.1 s and 2.2 s, then each 1.8-4.2 s apart, so a few fly at a time', () => {
    const t0 = start()
    let n = 3
    const random = () => ((n = (n * 16807) % 2147483647), n / 2147483647)
    const view = render(<NightSky random={random} shower />)
    expect(view.container.querySelectorAll('.dm-sky__star')).toHaveLength(SHOWER_COUNT)
    act(() => void vi.advanceTimersByTime(2200))
    expect(flights.map((f) => f.at - t0)).toEqual([0, 1100, 2200])
    act(() => void vi.advanceTimersByTime(30_000 - 2200))
    // about one start a second across the three: far more than the editor's one every 6 s
    expect(flights.length).toBeGreaterThanOrEqual(20)
    // two stars overlap in the sky at some moment
    const starts = flights.map((f) => f.at).sort((a, b) => a - b)
    expect(starts.some((t, i) => i > 0 && t - (starts[i - 1] as number) < FLIGHT_MS)).toBe(true)
  })

  it('the shower is off with reduced motion too', () => {
    setReducedMotion(true)
    render(<NightSky random={() => 0.5} shower />)
    act(() => void vi.advanceTimersByTime(60_000))
    expect(flights).toHaveLength(0)
  })

  it('[PBT] a shower star never waits less than a flight, whatever the random number', () => {
    fc.assert(
      fc.property(fc.double({ noNaN: false }), (r) => {
        const gap = showerGapMs(() => r)
        expect(gap).toBeGreaterThan(FLIGHT_MS)
        expect(gap).toBeLessThanOrEqual(SHOWER_GAP_MIN_MS + SHOWER_GAP_SPREAD_MS)
      }),
    )
    expect([0, 1, 2].map(showerFirstDelayMs)).toEqual([0, 1100, 2200])
  })

  it('the start screen shows the shower behind the banner and the cards', async () => {
    const { ctx } = createFakeCtx()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
    const { StartScreen } = await import('../../app/start/StartScreen')
    const { ImageStore } = await import('../../render/imageStore')
    const view = render(<StartScreen onOpen={() => undefined} images={new ImageStore()} />)
    const sky = view.container.querySelector('.dm-sky') as HTMLElement
    expect(sky.querySelectorAll('.dm-sky__star')).toHaveLength(SHOWER_COUNT)
    // the sky comes first in the page and has no z-index; the banner, the top and the cards sit above it
    const main = view.container.querySelector('.dm-start') as HTMLElement
    expect(main.firstElementChild).toBe(sky)
    for (const sel of ['.dm-start__band', '.dm-start__main', '.dm-start__top']) expect(skyCss).toMatch(new RegExp(`\\${sel}\\s*{[^}]*z-index:\\s*1`))
  })

  it('is never part of an export: the export and render code do not know about the sky', async () => {
    const { readFileSync, readdirSync } = await import('node:fs')
    const dirs = ['src/export', 'src/render']
    for (const dir of dirs) {
      for (const f of readdirSync(dir).filter((n) => /\.tsx?$/.test(n) && !/\.test\./.test(n))) {
        expect(readFileSync(`${dir}/${f}`, 'utf8'), `${dir}/${f}`).not.toMatch(/night-sky|shooting-star|NightSky|dm-sky/)
      }
    }
  })
})
