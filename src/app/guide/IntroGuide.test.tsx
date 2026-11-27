// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import editorCss from '../../editor/editor.css?raw'
import { ImageStore } from '../../render/imageStore'
import { createFakeCtx } from '../../render/testCtx'
import { StartScreen } from '../start/StartScreen'
import slide1Svg from './assets/slide1.svg?raw'
import { GUIDE_KEY, hasSeen, markSeen } from './guideMemory'
import { IntroGuide, SLIDES } from './IntroGuide'

const slideSvgs = import.meta.glob('./assets/slide*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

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
const dialog = () => screen.queryByRole('dialog', { name: /Welcome to Draw Motion|Pick a size|Draw how it moves|Give it a feel|Export and post/ })

describe('intro guide (Figma 338:7960)', () => {
  it('has the five slides from Figma, in order', () => {
    expect(SLIDES.map((s) => s.title)).toEqual(['Welcome to Draw Motion', 'Pick a size', 'Draw how it moves', 'Give it a feel', 'Export and post'])
    expect(SLIDES[0]?.line).toBe('Make a short product video by drawing how it moves. No timeline, no keyframes.')
  })

  it('opens once over the start screen; Skip remembers it was seen and it never comes back', () => {
    const m = memory()
    render(<StartScreen onOpen={vi.fn()} images={new ImageStore()} guideMemory={m.store} />)
    const d = dialog() as HTMLElement
    expect(d.getAttribute('aria-modal')).toBe('true')
    expect(d.closest('.dm-dim')).toBeTruthy() // the shared dim and blur
    expect(d.classList.contains('dm-window')).toBe(true) // the shared window shadow
    expect(screen.getByText('1 of 5')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(dialog()).toBeNull()
    expect(hasSeen('intro', m.store)).toBe(true)
    cleanup()
    render(<StartScreen onOpen={vi.fn()} images={new ImageStore()} guideMemory={m.store} />)
    expect(dialog()).toBeNull()
  })

  it('Next walks the slides; the last has only "Start creating", which ends it', () => {
    const onDone = vi.fn()
    render(<IntroGuide onDone={onDone} />)
    for (let i = 1; i < 5; i++) fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('5 of 5')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Start creating' }))
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('keys: → and Enter go on, ← goes back, Escape skips; focus stays inside', () => {
    const onDone = vi.fn()
    render(<IntroGuide onDone={onDone} />)
    const d = screen.getByRole('dialog')
    fireEvent.keyDown(d, { key: 'ArrowRight' })
    fireEvent.keyDown(d, { key: 'Enter' })
    expect(screen.getByText('3 of 5')).toBeTruthy()
    fireEvent.keyDown(d, { key: 'ArrowLeft' })
    expect(screen.getByText('2 of 5')).toBeTruthy()
    // opening focuses the guide itself, not a button (no focus ring until Tab)
    expect(document.activeElement).toBe(d)
    screen.getByRole('button', { name: 'Next' }).focus()
    fireEvent.keyDown(document.activeElement as Element, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Skip' }))
    fireEvent.keyDown(d, { key: 'Escape' })
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('matches Figma: 520 wide, #1C1917, 20 px corners; title Bold 24; line 15 white 80%; dots and buttons', () => {
    const rule = (sel: string) => new RegExp(`\\${sel}\\s*{([^}]*)}`).exec(editorCss)?.[1] ?? ''
    expect(rule('.dm-guide')).toMatch(/width:\s*520px[\s\S]*border-radius:\s*20px[\s\S]*background:\s*var\(--dm-panel\)/)
    expect(rule('.dm-guide__title')).toMatch(/font:\s*700 24px/)
    expect(rule('.dm-guide__line')).toMatch(/rgb\(255 255 255 \/ 80%\)/)
    expect(rule('.dm-guide__dot--on')).toMatch(/#9b7bff/)
    expect(editorCss).toMatch(/\.dm-guide__next\s*{\s*padding:\s*11px 20px;\s*background:\s*#6b3fd8/)
    expect(editorCss).toMatch(/prefers-reduced-motion: reduce\)\s*{\s*\.dm-guide__picture--in\s*{\s*animation:\s*none !important/)
  })

  it('the pictures are the Figma exports without backgrounds; only slide 1 has the glow; the ghost has no orange outline', () => {
    const files = Object.values(slideSvgs)
    expect(files).toHaveLength(5)
    for (const f of files) expect(f).not.toMatch(/fill="#1E1E1E"|fill="#404040"/)
    expect(files.filter((f) => /#D2D3FF/i.test(f))).toHaveLength(1)
    expect(slide1Svg).toMatch(/#D2D3FF/i)
    // the outline colour is the one in the Figma frame (James is still choosing it); never the orange one
    expect(slide1Svg).toMatch(/id="Orange silhouette"/)
    expect(slide1Svg).not.toMatch(/#F26B1D|#F97316|#EA580C/i)
  })

  it('the memory survives a broken storage (counts as not seen)', () => {
    const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(hasSeen('intro', broken)).toBe(false)
    expect(() => markSeen('intro', broken)).not.toThrow()
    expect(GUIDE_KEY.intro).toBe('draw-motion:intro-guide-seen')
  })
})
