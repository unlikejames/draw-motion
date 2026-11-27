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

  it('the focus ring only follows Tab: after a mouse click on Next, → hands focus back to the guide; after Tab it stays', () => {
    render(<IntroGuide onDone={vi.fn()} />)
    const d = screen.getByRole('dialog')
    const nextButton = screen.getByRole('button', { name: 'Next' })
    fireEvent.pointerDown(nextButton)
    nextButton.focus()
    fireEvent.click(nextButton)
    fireEvent.keyDown(nextButton, { key: 'ArrowRight' })
    expect(screen.getByText('3 of 5')).toBeTruthy()
    expect(document.activeElement).toBe(d)
    // reached with Tab: focus stays where the keyboard user put it
    fireEvent.keyDown(d, { key: 'Tab' })
    const skip = screen.getByRole('button', { name: 'Skip' })
    skip.focus()
    fireEvent.keyDown(skip, { key: 'ArrowRight' })
    expect(screen.getByText('4 of 5')).toBeTruthy()
    expect(document.activeElement).toBe(skip)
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

  it('slide 1 has the white rays over the glow and the #0B113C outline; slide 4 chips centred; slide 5 two see-through cards fanned behind', () => {
    // Figma 344:7738: rays first, then the lavender glow ("Ellipse 1"), then the ghost
    const rays = slide1Svg.indexOf('id="White radial rays')
    const glow = slide1Svg.indexOf('id="Ellipse 1"')
    expect(rays).toBeGreaterThan(-1)
    expect(glow).toBeGreaterThan(rays)
    expect(slide1Svg).toMatch(/<g id="Orange silhouette">\s*<use [^>]*fill="#0B113C"/)
    const slide4 = slideSvgs['./assets/slide4.svg'] ?? ''
    // Frame 10 (336:7551): 88 to 432 in a 520 wide picture, centred
    expect(slide4).toMatch(/<rect x="88" y="78" width="70" height="38"/)
    const slide5 = slideSvgs['./assets/slide5.svg'] ?? ''
    const fanned = [...slide5.matchAll(/transform="rotate\((-?[\d.]+) [^"]*" fill="white" fill-opacity="0.5"/g)].map((m) => Number(m[1]))
    expect(fanned).toHaveLength(2)
    expect(fanned[0]).toBeLessThan(0)
    expect(fanned[1]).toBeGreaterThan(0)
  })

  it('the pictures are the Figma exports without backgrounds; only slide 1 has the glow; the ghost has no orange outline', () => {
    const files = Object.values(slideSvgs)
    expect(files).toHaveLength(5)
    for (const f of files) expect(f).not.toMatch(/fill="#1E1E1E"|fill="#404040"/)
    expect(files.filter((f) => /#D2D3FF/i.test(f))).toHaveLength(1)
    expect(slide1Svg).toMatch(/#D2D3FF/i)
    // the outline colour is #0B113C (James, 2026-11-27); never the orange one
    expect(slide1Svg).not.toMatch(/#F26B1D|#F97316|#EA580C/i)
  })

  it('the memory survives a broken storage (counts as not seen)', () => {
    const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(hasSeen('intro', broken)).toBe(false)
    expect(() => markSeen('intro', broken)).not.toThrow()
    expect(GUIDE_KEY.intro).toBe('draw-motion:intro-guide-seen')
  })
})
