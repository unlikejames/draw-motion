// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ImageStore } from '../../render/imageStore'
import { createFakeCtx } from '../../render/testCtx'
import { StartScreen } from '../start/StartScreen'
import { GUIDE_KEY, hasSeen, markSeen } from './guideMemory'
import { IntroGuide, WELCOME, WELCOME_PRODUCTS } from './IntroGuide'
import { ARC, ARC_PATH, ART, INTRO_MS, LOOP_MS, PRICE_PATH, TILE, arcPoint, welcomeFrame } from './welcomeMotion'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1440 })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function memory() {
  const kept = new Map<string, string>()
  return { kept, store: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } }
}
const dialog = () => screen.queryByRole('dialog', { name: /Create animated posts/ })

describe('welcome card (James, 3 Dec; Figma 586:12041), one card in place of the five slides', () => {
  it("has James's words: the title, one line, three rows and one action", () => {
    render(<IntroGuide onDone={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Create animated poststhat stop the scroll')
    expect(screen.getByText('Draw a path and your product moves along it.')).toBeTruthy()
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([...WELCOME.rows])
    expect(screen.getAllByRole('button').map((b) => b.textContent || b.getAttribute('aria-label'))).toEqual(['Close', 'Make my first post'])
    // no slides left: no count, no dots, no Next or Skip
    expect(screen.queryByText(/of 5/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
  })

  it('opens once over the start screen; closing remembers it was seen and it never comes back', () => {
    const m = memory()
    render(<StartScreen onOpen={vi.fn()} images={new ImageStore()} guideMemory={m.store} />)
    const d = dialog() as HTMLElement
    expect(d.getAttribute('aria-modal')).toBe('true')
    expect(d.closest('.dm-dim')).toBeTruthy()
    expect(d.classList.contains('dm-window')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Make my first post' }))
    expect(dialog()).toBeNull()
    expect(hasSeen('intro', m.store)).toBe(true)
    cleanup()
    render(<StartScreen onOpen={vi.fn()} images={new ImageStore()} guideMemory={m.store} />)
    expect(dialog()).toBeNull()
  })

  it('× and Escape close it; Enter on the card goes on; Tab stays inside; focus starts on the card, not a button', () => {
    const onDone = vi.fn()
    render(<IntroGuide onDone={onDone} />)
    const d = screen.getByRole('dialog')
    expect(document.activeElement).toBe(d)
    const go = screen.getByRole('button', { name: 'Make my first post' })
    go.focus()
    fireEvent.keyDown(go, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.keyDown(d, { key: 'Escape' })
    fireEvent.keyDown(d, { key: 'Enter' })
    expect(onDone).toHaveBeenCalledTimes(3)
  })

  it('the art: five products on the arc, the price line and "New arrivals", each on its own path', () => {
    render(<IntroGuide onDone={vi.fn()} />)
    const art = document.querySelector('.dm-welcome__art') as HTMLElement
    expect(art.getAttribute('aria-hidden')).toBe('true')
    expect(art.querySelectorAll('.dm-welcome__product')).toHaveLength(WELCOME_PRODUCTS.length)
    expect(WELCOME_PRODUCTS).toHaveLength(5)
    // three paths drawn: the arc, the price line's (from the left) and the words' (from below); no pause markers
    expect(art.querySelectorAll('.dm-welcome__paths path')).toHaveLength(3)
    expect(art.querySelector('.dm-welcome__price')?.textContent).toBe('20% off this week')
    expect(art.querySelector('.dm-welcome__rise')?.textContent).toBe('New arrivals')
  })

  it('the arc is a true circle and every product sits exactly on it, at every moment of the loop', () => {
    for (let ms = 0; ms < INTRO_MS + LOOP_MS; ms += 137) {
      for (const p of welcomeFrame(ms).products) expect(Math.hypot(p.x - ARC.cx, p.y - ARC.cy)).toBeCloseTo(ARC.r, 6)
    }
    // the four on the card rest left to right, mirror images about the middle, and inside the art
    const rest = [1, 2, 3, 4].map((s) => arcPoint(s))
    expect(rest[0]?.x).toBeCloseTo(ART.width - (rest[3]?.x ?? 0), 6)
    expect(rest[1]?.y).toBeCloseTo(rest[2]?.y ?? 0, 6)
    for (const r of rest) expect(r.y + TILE / 2).toBeLessThan(ART.height)
    expect(ARC_PATH).toMatch(/A[\d.]+ [\d.]+ 0 0 1 570 370$/)
  })

  it('the price line spans the whole width; the price comes in from the left and leaves to the right', () => {
    expect(PRICE_PATH).toBe('M-20 34H540')
    expect(welcomeFrame(INTRO_MS).price.x).toBeLessThan(-300)
    expect(welcomeFrame(INTRO_MS + 2500).price.x).toBeCloseTo(0, 3)
    expect(welcomeFrame(INTRO_MS + 6000).price.x).toBeGreaterThan(300)
  })

  it('one loop, over and over: the same frame every 7.5 s', () => {
    expect(welcomeFrame(INTRO_MS + 1234)).toEqual(welcomeFrame(INTRO_MS + 1234 + LOOP_MS * 3))
  })

  it('the entry: the arc draws itself, then the products ride in along it, furthest first, and the loop joins with no seam', () => {
    expect(welcomeFrame(0).arc).toBe(0)
    expect(welcomeFrame(700).arc).toBeCloseTo(1, 2)
    // nothing is on the card before the arc starts to fill
    expect(welcomeFrame(0).products.every((p) => p.opacity === 0)).toBe(true)
    // mid-entry the products are still travelling: all to the left of where they will rest
    const mid = welcomeFrame(700).products
    const end = welcomeFrame(INTRO_MS - 1).products
    mid.forEach((p, i) => {
      if (p.opacity > 0) expect(p.x).toBeLessThanOrEqual((end[i]?.x ?? 0) + 1e-6)
    })
    // the hand-over: the last entry frame and the first loop frame put every product in the same place
    const join = welcomeFrame(INTRO_MS).products
    join.forEach((p, i) => {
      expect(p.x).toBeCloseTo(end[i]?.x ?? 0, 0)
      expect(p.y).toBeCloseTo(end[i]?.y ?? 0, 0)
    })
    // the price and the words wait for the entry
    expect(welcomeFrame(INTRO_MS - 1).price.opacity).toBe(0)
  })

  it('with Reduce Motion it still plays, but nothing travels: slots dissolve to the next product, words fade in place', () => {
    const a = welcomeFrame(INTRO_MS + 1000, true)
    const b = welcomeFrame(INTRO_MS + 2300, true)
    const slots = (f: typeof a) => f.products.filter((p) => p.opacity > 0).map((p) => Math.round(p.x))
    // the same four places before and after a swap
    expect(slots(a).sort()).toEqual(slots(b).sort())
    expect(welcomeFrame(INTRO_MS + 1680 - 600, true).products.some((p) => p.opacity < 1)).toBe(true) // mid-dissolve
    expect(welcomeFrame(INTRO_MS + 2500, true).price.x).toBe(0)
    expect(welcomeFrame(INTRO_MS + 3000, true).rise.y).toBe(0)
    // its entry fades in where things rest, with no travel
    const early = welcomeFrame(500, true).products.filter((p) => p.opacity > 0)
    for (const p of early) expect([1, 2, 3, 4].map((k) => Math.round(arcPoint(k).x))).toContain(Math.round(p.x))
  })

  it('the memory survives a broken storage (counts as not seen)', () => {
    const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(hasSeen('intro', broken)).toBe(false)
    expect(() => markSeen('intro', broken)).not.toThrow()
    expect(GUIDE_KEY.intro).toBe('draw-motion:intro-guide-seen')
  })
})

describe('the welcome card fits the window (James, 3 Dec: too tall on some screens)', () => {
  it('stays full size when it fits, and shrinks as one piece when the window is short or narrow', async () => {
    const { welcomeFit, WELCOME_MARGIN, WELCOME_MIN_SCALE } = await import('./IntroGuide')
    expect(welcomeFit(1440, 900, 520, 720)).toBe(1)
    expect(welcomeFit(1366, 600, 520, 720)).toBeCloseTo((600 - WELCOME_MARGIN * 2) / 720, 3)
    expect(welcomeFit(480, 1000, 520, 720)).toBeCloseTo((480 - WELCOME_MARGIN * 2) / 520, 3)
    // never below the floor, so the words stay readable
    expect(welcomeFit(1366, 200, 520, 720)).toBe(WELCOME_MIN_SCALE)
  })
})
