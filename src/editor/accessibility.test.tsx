// @vitest-environment jsdom
import { UI_SCALE, hitExtra } from './uiScale'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../render/testCtx'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { Editor } from './Editor'
import css from './editor.css?raw'
import { makeSampleScene } from './sampleScene'
import { bannedWordsIn } from './words'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function setup() {
  const store = createEditorStore(makeSampleScene())
  const view = render(
    <EditorStoreProvider store={store}>
      <Editor loadImages={() => Promise.resolve()} />
    </EditorStoreProvider>,
  )
  return { store, view }
}

/** The name a screen reader would speak: aria-label, then aria-labelledby, then the text inside, then the title. */
function nameOf(el: Element): string {
  const label = el.getAttribute('aria-label')
  if (label) return label.trim()
  const by = el.getAttribute('aria-labelledby')
  if (by) {
    const text = by
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ')
      .trim()
    if (text) return text
  }
  if (el.tagName === 'INPUT') {
    const id = el.getAttribute('id')
    const forLabel = id ? document.querySelector(`label[for="${id}"]`)?.textContent : ''
    if (forLabel?.trim()) return forLabel.trim()
  }
  return (el.textContent ?? '').trim() || (el.getAttribute('title') ?? '').trim()
}

const CONTROLS = 'button, input, [role="button"], [role="radio"], [role="switch"], [role="slider"]'

describe('every control has a name and works from the keyboard', () => {
  it('every button, switch, radio, slider and marker has a spoken name', () => {
    const { view } = setup()
    const controls = Array.from(view.container.querySelectorAll(CONTROLS))
    expect(controls.length).toBeGreaterThan(30)
    for (const el of controls) expect(nameOf(el), `${el.tagName} ${el.className}`).not.toBe('')
  })

  it('every control can be reached by Tab: a real button or input, or a role with a tab stop', () => {
    const { view } = setup()
    for (const el of Array.from(view.container.querySelectorAll(CONTROLS))) {
      const native = ['BUTTON', 'INPUT'].includes(el.tagName)
      const tabindex = el.getAttribute('tabindex')
      expect(native || tabindex !== null, `${el.tagName} ${el.className}`).toBe(true)
      // a radio group has one tab stop and arrow keys; the other radios are tabindex -1 on purpose
      if (!native && el.getAttribute('role') !== 'radio') expect(tabindex).not.toBe('-1')
    }
  })

  it('the regions come in the order a keyboard user expects: left panel, top bar, scene, right column, bottom bar', () => {
    const { view } = setup()
    const order = ['.dm-left', '.dm-topbar', '.dm-main', '.dm-right', '.dm-bottombar'].map((s) => view.container.querySelector(s) as Element)
    for (let k = 0; k < order.length - 1; k++) {
      expect(order[k]?.compareDocumentPosition(order[k + 1] as Element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
  })

  it('also with a pause point selected', () => {
    const { store, view } = setup()
    act(() => store.getState().selectPause({ pathId: 'dev-path', index: 0 }))
    for (const el of Array.from(view.container.querySelectorAll(CONTROLS))) expect(nameOf(el), `${el.tagName} ${el.className}`).not.toBe('')
    expect(screen.getByRole('button', { name: /^Remove pause point 1 of/ })).toBeTruthy() // the x on the marker
    expect(screen.getByRole('textbox', { name: 'Seconds for all objects' })).toBeTruthy()
    expect(screen.getAllByRole('textbox', { name: /^Seconds for/ }).length).toBeGreaterThan(1)
  })

  it('uses plain words everywhere, in the markup and in the spoken names', () => {
    const { view } = setup()
    const spoken = Array.from(view.container.querySelectorAll(CONTROLS))
      .map(nameOf)
      .join(' ')
    expect(bannedWordsIn(`${view.container.textContent ?? ''} ${spoken}`)).toEqual([])
  })
})

describe('focus ring, click targets and reduced motion in the stylesheet', () => {
  it('shows a ring on keyboard focus only', () => {
    expect(css).toMatch(/\.dm-editor :focus-visible\s*{[^}]*outline:\s*2px solid/)
    expect(css).not.toMatch(/\.dm-editor :focus[^-]/)
  })

  /** The click area is the picture plus whatever the ::after grows it by. Each pair is [picture, growth on both sides]. */
  const hit = (picture: number, inset: number) => picture + Math.abs(inset) * 2

  it('every small control has a click area of at least 44px', () => {
    const rows: [string, number, number][] = [
      ['undo and redo (40, -2)', 40, -2],
      ['Export (42, -2)', 42, -2],
      ['Move / Draw segment height (34, -5)', 34, -5],
      ['ready-made path button (45, 0)', 45, 0],
      ['row handle width (6, -19)', 6, -19],
      ['row handle height (32, -6)', 32, -6],
      ['eye width (20, -12)', 20, -12],
      ['eye height (20, -12)', 20, -12],
      ['pause row (40, -2)', 40, -2],
      ['stepper button (36, -4)', 36, -4],
      ['switch width (39, -3)', 39, -3],
      ['switch height (24, -10)', 24, -10],
      ['Fit button (36, -4)', 36, -4],
      ['tile remove (16, -14)', 16, -14],
    ]
    for (const [name, picture, inset] of rows) expect(hit(picture, inset), name).toBeGreaterThanOrEqual(44)
    // inside the scaled chrome every ::after grows by --dm-hit-extra more, so the area is still 44px on screen
    for (const [name, picture, inset] of rows) expect((hit(picture, inset) + 2 * hitExtra()) * UI_SCALE, name).toBeGreaterThanOrEqual(44 - 1e-9)
    // and the stylesheet really has those growths
    expect(css).toMatch(/\.dm-handle::after\s*{[^}]*inset:\s*calc\(-6px\s*-\s*var\(--dm-hit-extra\)\) calc\(-19px\s*-\s*var\(--dm-hit-extra\)\)/)
    expect(css).toMatch(/\.dm-eye::after\s*{[^}]*inset:\s*calc\(-12px\s*-\s*var\(--dm-hit-extra\)\)/)
    expect(css).toMatch(/\.dm-tool::after\s*{[^}]*inset:\s*calc\(-5px\s*-\s*var\(--dm-hit-extra\)\) 0/)
    expect(css).toMatch(/\.dm-switch::after\s*{[^}]*inset:\s*calc\(-10px\s*-\s*var\(--dm-hit-extra\)\) calc\(-3px\s*-\s*var\(--dm-hit-extra\)\)/)
    expect(css).toMatch(/\.dm-zoom__fit::after\s*{[^}]*inset:\s*calc\(-4px\s*-\s*var\(--dm-hit-extra\)\)/)
    expect(css).toMatch(/\.dm-stepper__button::after\s*{[^}]*inset:\s*calc\(-4px\s*-\s*var\(--dm-hit-extra\)\)/)
    expect(css).toMatch(/\.dm-stepper__value::after\s*{[^}]*inset:\s*calc\(-9px\s*-\s*var\(--dm-hit-extra\)\) 0/)
  })

  it('decorative motion stops for reduced motion, and the user\'s own preview does not', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-reel__spin\s*{[^}]*transform:\s*none !important/)
    // the only other motion is reordering a Motion Stack row (rows slide, the lifted copy settles), and it stops too
    const transitions = (css.match(/[^{}]+\{[^}]*transition:[^}]*\}/g) ?? []).map((r) => r.split('{')[0].split('*/').pop()?.trim())
    // and the start screen's templates fading while "Describe it" sets up (Spec 5), which stops too
    expect(transitions).toEqual([
      '.dm-stack__list--dragging .dm-row',
      '.dm-stack__list--dragging .dm-row--dragging',
      '.dm-lifted--settling',
      '@media (prefers-reduced-motion: reduce)',
      '.dm-start__main',
      '@media (prefers-reduced-motion: reduce)',
      // a template tile's loading placeholder fades away once its pictures and fonts are in (James, 3 Dec), and stops too
      '.dm-ttile__loading',
      '@media (prefers-reduced-motion: reduce)',
      // the start title's caret fades away once the typing settles (James, 3 Dec)
      '.dm-typed__caret--gone',
    ])
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-ttile__loading\s*{\s*transition:\s*none/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-start__main\s*{\s*transition:\s*none/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-stack__list--dragging \.dm-row,\s*\.dm-lifted--settling\s*{\s*transition:\s*none/)
    // the animations: the export cauldron's bubbles (design.md) and the intro guide's slide-in; both stop for reduced motion
    // and the step tour ghost's float (2.5 s, 4 px), which stops too
    // the intro guide slides' own animations (dm-ga-*, James 2026-11-27) stop too (see IntroGuide.test.tsx)
    // and the start screen webs' pumpkins and stars (dm-web-*, see StartScreen.test.tsx), which stop too
    expect(css.match(/@keyframes [\w-]+/g)?.filter((k) => !k.startsWith('@keyframes dm-ga-'))).toEqual([
      '@keyframes dm-web-bob',
      '@keyframes dm-web-stretch',
      // "Describe it" (Spec 5, Apple look): the status chip's shimmer, which stops too
      // the shimmering words next to the diamond loader (the loader itself is a canvas that draws one still frame)
      '@keyframes dm-shine',
      // the start page's haunting: ghosts crossing the sky and the witch gliding between the tombs (James, 2 Dec)
      '@keyframes dm-ghost-cross',
      '@keyframes dm-ghost-cross-left',
      // James's ghost sways from the head and blinks as it flies (2 Dec)
      '@keyframes dm-ghost-sway',
      '@keyframes dm-ghost-blink',
      '@keyframes dm-ghost-bob',
      '@keyframes dm-witch-glide',
      // the witch leans into the glide, squashes through each turn and rocks a beat behind her bob (James, 3 Dec)
      '@keyframes dm-witch-lean',
      '@keyframes dm-witch-turn',
      '@keyframes dm-witch-float',
      '@keyframes dm-witch-rock',
      '@keyframes dm-guide-in',
      '@keyframes dm-tour-float',
      '@keyframes dm-bubble',
      // the glow behind the cauldron breathes with the bubbles, and stops with them (.dm-cauldron--bubbling *)
      '@keyframes dm-glow-breathe',
      '@keyframes dm-glow-deepen',
      // the size menu opens with a fade and a small grow (449:9269); with reduced motion it only fades
      '@keyframes dm-sizemenu-in',
      '@keyframes dm-sizemenu-fade',
      // the Loop tiles play their loop on hover (James, 2026-12-02), and stop for reduced motion
      '@keyframes dm-loop-spin',
      '@keyframes dm-loop-breathe',
      '@keyframes dm-loop-bob',
      '@keyframes dm-loop-sway',
      // the loading placeholder's light sweep (James, 3 Dec), still for reduced motion
      '@keyframes dm-skeleton-sweep',
      '@keyframes dm-sparkle-twinkle',
      // the start title's caret blinks between words (James, 3 Dec), still for reduced motion
      '@keyframes dm-caret-blink',
    ])
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-typed__caret--blink\s*{\s*animation:\s*none/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-looptile:hover \.dm-looptile__icon\s*{\s*animation:\s*none/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-sizemenu-at\s*{\s*animation:\s*dm-sizemenu-fade/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-web-hang,\s*\.dm-web-thread\s*{\s*animation:\s*none !important/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-shimmer\s*{\s*animation:\s*none/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-guide__picture \*/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-tour__ghost\s*{\s*animation:\s*none !important/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-guide__picture--in\s*{\s*animation:\s*none !important/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-cauldron--bubbling \*\s*{\s*animation:\s*none !important/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-haunt__ghost,\s*\.dm-haunt__witch,\s*\.dm-haunt__turn,\s*\.dm-haunt__lean,\s*\.dm-haunt__float,\s*\.dm-haunt__rock,\s*\.dm-haunt__body,\s*\.dm-haunt__eyes\s*{\s*animation:\s*none !important/)
    expect(css).not.toMatch(/prefers-reduced-motion[^{]*{[^}]*\.dm-workspace/) // the scene preview keeps moving
  })
})
