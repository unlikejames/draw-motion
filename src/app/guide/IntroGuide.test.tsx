// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import welcomeCss from './welcome.css?raw'
import { ImageStore } from '../../render/imageStore'
import { createFakeCtx } from '../../render/testCtx'
import { StartScreen } from '../start/StartScreen'
import { GUIDE_KEY, hasSeen, markSeen } from './guideMemory'
import { IntroGuide, WELCOME, WELCOME_PRODUCTS } from './IntroGuide'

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
const rule = (sel: string) => new RegExp(`\\${sel}\\s*{([^}]*)}`).exec(welcomeCss)?.[1] ?? ''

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

  it('one loop that never stops until the card closes; price in from the left; still for Reduce Motion', () => {
    for (const sel of ['.dm-welcome__product', '.dm-welcome__price', '.dm-welcome__rise']) expect(rule(sel), sel).toMatch(/7\.5s[^;]*infinite/)
    // the price line enters from the left (a negative start) and leaves to the right
    expect(welcomeCss).toMatch(/@keyframes dm-welcome-price\s*{\s*0%\s*{\s*translate:\s*-360px 0/)
    // products step along the arc in fifths, a step apart
    expect(rule('.dm-welcome__product')).toMatch(/animation-delay:\s*calc\(-1\.5s \* \(var\(--i\) \+ 1\)\)/)
    expect(welcomeCss).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-welcome__product,\s*\.dm-welcome__price,\s*\.dm-welcome__rise\s*{\s*animation:\s*none/)
  })

  it('the animations move only position, turn and see-through (no layout)', () => {
    const frames = [...welcomeCss.matchAll(/@keyframes (dm-welcome-[\w-]+)\s*{([\s\S]*?)\n}/g)]
    expect(frames).toHaveLength(3)
    const allowed = new Set(['offset-distance', 'opacity', 'rotate', 'translate'])
    for (const [, name, body] of frames) {
      const props = [...(body ?? '').matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1])
      for (const p of props) expect(allowed.has(p as string), `${name}: ${p}`).toBe(true)
    }
  })

  it('the memory survives a broken storage (counts as not seen)', () => {
    const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(hasSeen('intro', broken)).toBe(false)
    expect(() => markSeen('intro', broken)).not.toThrow()
    expect(GUIDE_KEY.intro).toBe('draw-motion:intro-guide-seen')
  })
})
