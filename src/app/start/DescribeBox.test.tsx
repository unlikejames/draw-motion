// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../../render/testCtx'
import { ImageStore } from '../../render/imageStore'
import { ImageLibrary } from '../../editor/imageLibrary'
import editorCss from '../../editor/editor.css?raw'
import { buildFromPlan } from '../../ai/buildFromPlan'
import { repairPlan } from '../../ai/plan'
import { samplePlan } from '../../ai/testPlan'
import { LINES, requestSetup } from '../../ai/setupClient'
import { MIN_LOADING_MS, setLoadingFloor } from '../../ai/useSlow'
import type { SetupAsk, SetupOptions, SetupResult } from '../../ai/setupClient'
import { EXAMPLE_TICK_MS, PLACEHOLDER, STEP_MS, WAITING_STEP, statusSteps } from './DescribeBox'
import { EXAMPLE_PROMPTS, FADE_MS, HOLD_MS, TYPE_MS, exampleAt } from './examplePrompts'
import { CREEP_SECONDS, PROMPT_RADIUS, PROMPT_SHADOWS, PROMPT_STROKE, glowLevel, glowMotion } from './PromptGlow'
import { StartScreen } from './StartScreen'
import type { Opened } from './StartScreen'

// voice-glow draws with canvas and WebGL, which jsdom has not got: a stand-in that keeps the props it was given
const beams: Record<string, unknown>[] = []
vi.mock('voice-glow', () => ({
  VoiceBeam: (props: Record<string, unknown> & { children: ReactNode; className?: string }) => {
    beams.push(props)
    return (
      <div className={props.className} data-testid="voice-beam">
        {props.children}
      </div>
    )
  },
}))

type Request = (ask: SetupAsk, opts?: SetupOptions) => Promise<SetupResult>

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1440 })
  vi.useFakeTimers()
  URL.createObjectURL = vi.fn(() => 'blob:photo')
  URL.revokeObjectURL = vi.fn()
  beams.length = 0
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function setup(request: Request, extra: { makeLibrary?: () => ImageLibrary } = {}) {
  const onOpen = vi.fn<(o: Opened) => void>()
  render(<StartScreen onOpen={onOpen} images={new ImageStore()} request={request} {...extra} />)
  return onOpen
}
const field = () => screen.getByRole('textbox', { name: 'Describe your post' }) as HTMLTextAreaElement
const send = () => screen.getByRole('button', { name: 'Set it up' })
const type = (text: string) => fireEvent.change(field(), { target: { value: text } })
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const chips = () => [...document.querySelectorAll('.dm-describe__options .dm-describe__chip')].map((c) => c.textContent)
const example = () => document.querySelector('.dm-describe__example') as HTMLElement | null
/** A request that answers when told to. */
function held() {
  let answer: (r: SetupResult) => void = () => {}
  const signals: AbortSignal[] = []
  const request = vi.fn<Request>((_ask, opts) => {
    if (opts?.signal) signals.push(opts.signal)
    return new Promise((resolve) => (answer = resolve))
  })
  return { request, answer: (r: SetupResult) => answer(r), signals }
}
// every block whose selector ends with `sel`, joined
const rule = (sel: string) => [...editorCss.matchAll(new RegExp(`(?:^|[\\n}])\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*{([^}]*)}`, 'g'))].map((m) => m[1]).join('\n')
const token = (name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(editorCss)?.[1]?.trim()
function reducedMotion<T>(run: () => Promise<T> | T) {
  const before = window.matchMedia
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: (q: string) => ({ matches: q.includes('reduce'), media: q }) })
  return Promise.resolve(run()).finally(() => Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: before }))
}

describe('Describe it: empty and typed (Figma "Apple look" 400:12493, 400:12908)', () => {
  it('the send button is pale until there are words; Enter sends', async () => {
    const { request } = held()
    setup(request)
    expect(send().hasAttribute('disabled')).toBe(true)
    type('   ')
    expect(send().hasAttribute('disabled')).toBe(true)
    type('New sneakers, 20% off, make it bouncy')
    expect(send().hasAttribute('disabled')).toBe(false)
    fireEvent.keyDown(field(), { key: 'Enter' })
    await wait(0)
    expect(request).toHaveBeenCalledWith({ prompt: 'New sneakers, 20% off, make it bouncy', size: 'reel', hasPhoto: false }, expect.anything())
    expect(rule('.dm-describe__send:disabled')).toMatch(/background:\s*rgb\(107 63 216 \/ 25%\)/)
    expect(rule('.dm-describe__send')).toMatch(/background:\s*#6b3fd8/)
  })

  it('clicking or typing in the box adds no outline, ring or glow; buttons and chips keep their focus rings', () => {
    expect(editorCss).not.toMatch(/\.dm-describe__box[^{]*:(focus|focus-visible|focus-within|has\()/)
    expect(editorCss).not.toMatch(/\.dm-describe__content[^{]*:focus/)
    const f = rule('.dm-describe__field:focus,\n.dm-describe__field:focus-visible')
    expect(f).toMatch(/outline:\s*none/)
    expect(f).toMatch(/box-shadow:\s*none/)
    expect(rule('.dm-describe__field')).toMatch(/outline:\s*none/)
    expect(editorCss).toMatch(/\.dm-describe__chip:focus-visible,[\s\S]*?\.dm-describe__send:focus-visible\s*{\s*outline:\s*2px solid/)
  })

  it('the box is dark glass with the lavender 1.5 px edge; the words are 15/22', () => {
    const box = rule('.dm-describe__box')
    expect(box).toMatch(/background:\s*var\(--dm-glass\)/)
    expect(box).toMatch(/backdrop-filter:\s*blur\(15px\)/)
    // the edge and the shadow follow the smoothed outline (Squircle), not a box-shadow
    expect(box).not.toMatch(/box-shadow/)
    expect(PROMPT_STROKE).toEqual({ width: 1.5, color: '#b9a4f5' })
    expect(PROMPT_SHADOWS).toEqual([{ x: 0, y: 12, blur: 32, spread: -8, color: 'rgb(41 10 115 / 35%)' }])
    expect(PROMPT_RADIUS).toBe(20)
    setup(held().request)
    expect(document.querySelector('.dm-describe__box')?.hasAttribute('data-squircle')).toBe(true)
    expect(rule('.dm-describe__field')).toMatch(/font:\s*400 15px\/22px/)
  })

  it('nothing under the box: no "Try:" chips and no privacy line (James removed it, 28 Nov), also while it sets up', async () => {
    setup(held().request)
    const nothingUnder = () => {
      expect(screen.queryByText('Try:')).toBeNull()
      expect(screen.queryByText(/sent to Google|stays on your device/)).toBeNull()
      expect(document.querySelector('.dm-describe__try, .dm-describe__suggestion, .dm-describe__privacy')).toBeNull()
    }
    nothingUnder()
    expect(editorCss).not.toMatch(/\.dm-describe__try|\.dm-describe__suggestion|\.dm-describe__privacy/)
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    nothingUnder()
  })

  it('no counter in the box (Figma 02b); the limit is 600 characters', () => {
    setup(held().request)
    expect(field().maxLength).toBe(600)
    type('x'.repeat(500))
    expect(document.querySelector('.dm-describe__count')).toBeNull()
    expect(screen.queryByText(/\/600|\/200/)).toBeNull()
    expect(editorCss).not.toMatch(/\.dm-describe__count/)
  })

  it('a long prompt keeps its end and the caret in view', () => {
    setup(held().request)
    Object.defineProperty(field(), 'scrollHeight', { configurable: true, value: 110 })
    type('Make a bouncy reel for my new sneakers, 20% off this week only. '.repeat(5))
    expect(field().scrollTop).toBe(110)
  })

  it('a long prompt never grows the box: the words scroll in a fixed 44 px area with a thin 4 px bar (02b, 414:11894)', () => {
    setup(held().request)
    type('A long prompt '.repeat(14))
    expect(rule('.dm-describe__box')).toMatch(/(^|\s)height:\s*120px/)
    const f = rule('.dm-describe__field')
    expect(f).toMatch(/(^|\s)height:\s*44px/)
    expect(f).toMatch(/overflow-y:\s*auto/)
    expect(f).toMatch(/resize:\s*none/)
    expect(f).toMatch(/scrollbar-width:\s*thin/)
    expect(rule('.dm-describe__field::-webkit-scrollbar')).toMatch(/width:\s*4px/)
    expect(rule('.dm-describe__field::-webkit-scrollbar-thumb')).toMatch(/rgb\(255 255 255 \/ 35%\)/)
    // a textarea keeps its caret in view by scrolling itself; nothing makes it grow
    expect(field().rows).toBe(2)
    expect(field().style.height).toBe('')
  })

  it('the photo chip shows the picked photo as a 20 px circle with a remove x; only "has a photo" is sent', async () => {
    const { request } = held()
    setup(request)
    const file = new File(['img'], 'sneaker.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('Choose your product photo'), { target: { files: [file] } })
    expect(screen.getByText('sneaker.png')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Add your product photo' })).toBeNull()
    // the 20 px photo sits concentric with the round end: the pill works out its side from --icon
    expect(rule('.dm-describe__thumb')).toMatch(/--icon:\s*20px/)
    expect(rule('.dm-describe__thumb')).toMatch(/border-radius:\s*50%/)
    expect(screen.getByText('sneaker.png').closest('.dm-pill')).not.toBeNull()
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    expect(request.mock.calls[0]?.[0]).toEqual({ prompt: 'shoe', size: 'reel', hasPhoto: true })
  })

  it('a file that is not a picture is ignored; remove takes the photo off', () => {
    setup(held().request)
    fireEvent.change(screen.getByLabelText('Choose your product photo'), { target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] } })
    expect(screen.queryByText('notes.txt')).toBeNull()
    fireEvent.change(screen.getByLabelText('Choose your product photo'), { target: { files: [new File(['img'], 'shoe.jpg', { type: 'image/jpeg' })] } })
    fireEvent.click(screen.getByRole('button', { name: 'Remove shoe.jpg' }))
    expect(screen.getByRole('button', { name: 'Add your product photo' })).toBeTruthy()
  })

  it('the size menu (449:9269): no hints, a tick only on the current size, arrows move, Escape gives focus back', () => {
    setup(held().request)
    const chip = screen.getByRole('button', { name: /^Size: / })
    fireEvent.click(chip)
    const rows = screen.getAllByRole('menuitemradio')
    expect(rows.map((r) => r.textContent)).toEqual(['Reel 9:16', 'Post 4:5', 'Wide 16:9', 'Custom size…'])
    expect(rows.map((r) => r.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false', 'false'])
    expect(rows.map((r) => r.querySelector('.dm-sizemenu__check img') !== null)).toEqual([true, false, false, false])
    expect(document.activeElement).toBe(rows[0])
    const menu = screen.getByRole('menu', { name: 'Size' })
    expect(menu.closest('.dm-sizemenu-at')?.parentElement).toBe(document.body)
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(rows[1])
    fireEvent.keyDown(menu, { key: 'ArrowUp' })
    fireEvent.keyDown(menu, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(rows[3])
    fireEvent.keyDown(menu, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(chip)
  })

  it('the size menu (449:9269), now the Apple dark menu like every drop-down (James, 3 Dec): solid, 200 wide, 5 in, 32 px rows', () => {
    const m = rule('.dm-sizemenu')
    for (const v of ['width:\\s*200px', 'padding:\\s*5px', 'background:\\s*var\\(--dm-menu-fill\\)']) expect(m).toMatch(new RegExp(v))
    expect(m).not.toMatch(/backdrop-filter/)
    const r = rule('.dm-sizemenu__row')
    for (const v of ['height:\\s*32px', 'border-radius:\\s*8px', 'padding:\\s*0 10px 0 8px', 'gap:\\s*8px']) expect(r).toMatch(new RegExp(v))
  })
})

describe('the rotating example (Figma 394:12228)', () => {
  it('[clock] types in, holds about 3 s, fades, then the next one', () => {
    const first = EXAMPLE_PROMPTS[0]
    expect(exampleAt(0)).toEqual({ index: 0, text: first.slice(0, 1), opacity: 1 })
    expect(exampleAt(TYPE_MS * 10).text).toBe(first.slice(0, 11))
    const typed = first.length * TYPE_MS
    expect(exampleAt(typed + 10)).toEqual({ index: 0, text: first, opacity: 1 })
    expect(exampleAt(typed + HOLD_MS - 10).opacity).toBe(1)
    expect(exampleAt(typed + HOLD_MS + FADE_MS / 2).opacity).toBeCloseTo(0.5, 1)
    expect(exampleAt(typed + HOLD_MS + FADE_MS + 1).index).toBe(1)
    expect(EXAMPLE_PROMPTS).toEqual([
      'Make a bouncy reel for my new sneakers, 20% off this week',
      'My burgers are $12 each, make the price drop in',
      "We're opening our new shop this Saturday, make it exciting",
      'Show off my handmade leather bags, slow and classy',
    ])
  })

  it('shows in the empty box and moves on; the real placeholder is empty meanwhile', async () => {
    setup(held().request)
    expect(field().placeholder).toBe('')
    expect(example()?.getAttribute('aria-hidden')).toBe('true')
    const span = EXAMPLE_PROMPTS[0].length * TYPE_MS + HOLD_MS + FADE_MS
    await wait(EXAMPLE_TICK_MS * 3)
    expect(EXAMPLE_PROMPTS[0].startsWith(example()?.textContent ?? 'x')).toBe(true)
    await wait(span)
    expect(EXAMPLE_PROMPTS[1].startsWith(example()?.textContent ?? 'x')).toBe(true)
  })

  it('stops the moment you type, and the plain placeholder comes back if you clear it', async () => {
    setup(held().request)
    fireEvent.keyDown(field(), { key: 'a' })
    type('a')
    expect(example()).toBeNull()
    type('')
    expect(example()).toBeNull()
    expect(field().placeholder).toBe(PLACEHOLDER)
  })

  it('stops the moment you click in the box', () => {
    setup(held().request)
    fireEvent.pointerDown(field())
    expect(example()).toBeNull()
    expect(field().placeholder).toBe(PLACEHOLDER)
  })

  it('Tab (or →) fills in the example that is showing', async () => {
    setup(held().request)
    const span = EXAMPLE_PROMPTS[0].length * TYPE_MS + HOLD_MS + FADE_MS
    await wait(span + EXAMPLE_TICK_MS * 2)
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    act(() => {
      field().dispatchEvent(tab)
    })
    expect(tab.defaultPrevented).toBe(true)
    expect(field().value).toBe(EXAMPLE_PROMPTS[1])
    expect(example()).toBeNull()
    // once there are words, Tab moves on as usual
    const again = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    field().dispatchEvent(again)
    expect(again.defaultPrevented).toBe(false)
    cleanup()
    setup(held().request)
    fireEvent.keyDown(field(), { key: 'ArrowRight' })
    expect(field().value).toBe(EXAMPLE_PROMPTS[0])
  })

  it('with reduced motion the first example stays, whole and still', () =>
    reducedMotion(async () => {
      setup(held().request)
      expect(example()?.textContent).toBe(EXAMPLE_PROMPTS[0])
      await wait(20_000)
      expect(example()?.textContent).toBe(EXAMPLE_PROMPTS[0])
      expect(example()?.style.opacity).toBe('1')
    }))
})

describe('sizes come from the tokens (James, 28 Nov)', () => {
  it('chips are 32 px .dm-pill buttons with 16 px icons, Medium 13 (the pill works out the padding)', () => {
    expect(token('--dm-chip-h')).toBe('32px')
    expect(token('--dm-chip-icon')).toBe('16px')
    expect(token('--dm-chip-font')).toMatch(/^500 13px/)
    const chip = rule('.dm-describe__chip')
    for (const v of ['--h:\\s*var\\(--dm-chip-h\\)', '--icon:\\s*var\\(--dm-chip-icon\\)', '--bd:\\s*1px', 'font:\\s*var\\(--dm-chip-font\\)']) expect(chip).toMatch(new RegExp(v))
    setup(held().request)
    expect(screen.getByRole('button', { name: /^Size: / }).classList.contains('dm-pill')).toBe(true)
  })

  it('buttons: main 48 high Medium 15, small 32 high Medium 13', () => {
    expect(token('--dm-btn-main-h')).toBe('48px')
    expect(token('--dm-btn-main-font')).toMatch(/^500 15px/)
    expect(token('--dm-btn-small-h')).toBe('32px')
    expect(token('--dm-btn-small-font')).toMatch(/^500 13px/)
  })

  it('windows, info box, tabs, rows and panels', () => {
    expect([token('--dm-win-radius'), token('--dm-win-pad-top'), token('--dm-win-pad'), token('--dm-win-gap')]).toEqual(['38px', '31px', '21px', '20px'])
    expect(token('--dm-win-title-font')).toMatch(/^500 24px/)
    expect([token('--dm-info-radius'), token('--dm-info-fill'), token('--dm-info-edge'), token('--dm-info-pad'), token('--dm-info-row'), token('--dm-info-divider')]).toEqual([
      '24px',
      'rgb(255 255 255 / 4%)',
      'rgb(255 255 255 / 10%)',
      '1px 14px',
      '44px',
      'rgb(255 255 255 / 5%)',
    ])
    expect([token('--dm-seg-inset'), token('--dm-seg-tab-h'), token('--dm-seg-tab-pad')]).toEqual(['3px', '30px', '0 12px'])
    expect([token('--dm-row-h'), token('--dm-row-radius'), token('--dm-row-pad'), token('--dm-row-gap')]).toEqual(['40px', '12px', '8px', '8px'])
    expect(token('--dm-side-panel-radius')).toBe('28px')
    expect(token('--dm-topbar-radius')).toBe('20px 28px 28px 20px')
  })
})

describe('Describe it: setting up (Figma 400:13104)', () => {
  it('two chips: the size and one status chip whose words change; templates at 35%; then the editor opens', async () => {
    const { request, answer } = held()
    const onOpen = setup(request)
    type('New sneakers, 20% off, make it bouncy')
    fireEvent.click(send())
    await wait(0)
    expect(document.querySelector('.dm-describe__box--busy')).not.toBeNull()
    expect(chips()).toEqual(['Reel 9:16', WAITING_STEP])
    expect(screen.getByRole('status').textContent).toBe('Reading your words…')
    expect(screen.queryByText(/Setting up your post/)).toBeNull()
    expect(document.querySelector('.dm-describe__chip--status .dm-diamond')).not.toBeNull()
    expect(document.querySelector('.dm-describe__chip--status .dm-shimmer')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Set it up' })).toBeNull()
    const main = document.querySelector('.dm-start__main') as HTMLElement
    expect(main.className).toContain('dm-start__main--busy')
    expect(main.hasAttribute('inert')).toBe(true)
    expect(rule('.dm-start__main--busy')).toMatch(/opacity:\s*0?\.35/)

    await act(async () => answer({ kind: 'plan', plan: samplePlan }))
    expect(chips()).toEqual(['Reel 9:16', 'Drawing the path…'])
    await wait(STEP_MS)
    expect(chips()[1]).toBe('Picking the feel…')
    await wait(STEP_MS)
    expect(chips()[1]).toBe('Writing “20% off”…')
    expect(document.querySelectorAll('.dm-describe__chip')).toHaveLength(2)
    expect(onOpen).not.toHaveBeenCalled()
    await wait(STEP_MS)
    const frame = { width: 1080, height: 1920 }
    // the result opens on the stage first (Figma 06); "Use this" opens the editor
    expect(onOpen).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: "Here's your post" })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Use this' }))
    expect(onOpen).toHaveBeenCalledWith({ scene: buildFromPlan(repairPlan(samplePlan, { ...frame, hasPhoto: false }).plan, { size: frame }) })
  })

  it('the status words for a plan with no text', () => {
    expect(statusSteps({ ...samplePlan, objects: samplePlan.objects.filter((o) => o.kind !== 'text') })).toEqual(['Drawing the path…', 'Picking the feel…', 'Putting it together…'])
  })

  it('the glow runs only while the AI works: voice-glow, dither, its own colours, dark; the content above it', async () => {
    const { request, answer } = held()
    setup(request)
    expect(screen.queryByTestId('voice-beam')).toBeNull()
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    const beam = screen.getByTestId('voice-beam')
    expect(beam.className).toContain('dm-describe__beam')
    expect(beam.parentElement?.className).toContain('dm-describe__box')
    const props = beams.at(-1) ?? {}
    expect(props.borderRadius).toBe(20)
    // the library's sheet makes its host relative: it still fills the box, or the words and chips would vanish
    expect(rule('.dm-describe__beam')).toMatch(/width:\s*100%;\s*height:\s*100%/)
    expect([props.look, props.theme]).toEqual(['dither', 'dark'])
    expect(props).not.toHaveProperty('palette')
    expect(props).not.toHaveProperty('colors')
    expect(typeof props.level).toBe('function')
    const motion = (props.motion as () => { gather: number; offset: number })()
    expect(motion.gather).toBe(0)
    expect(rule('.dm-describe__content')).toMatch(/z-index:\s*5/)
    // it stops when the result arrives
    await act(async () => answer({ kind: 'plan', plan: samplePlan }))
    await wait(STEP_MS * 4)
    expect(screen.queryByTestId('voice-beam')).toBeNull()
  })

  it('the glow stops on Stop', async () => {
    const { request } = held()
    setup(request)
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    expect(screen.getByTestId('voice-beam')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(screen.queryByTestId('voice-beam')).toBeNull()
  })

  it('[glow] creeps left to right and back over 6.5 s with gather 0; still in the middle with reduced motion', () => {
    expect(glowMotion(0, false)).toEqual({ gather: 0, offset: -1, stretch: 0, heldLevel: 0, cornerFollow: 0 })
    expect(glowMotion(CREEP_SECONDS / 2, false).offset).toBeCloseTo(0, 6)
    expect(glowMotion(CREEP_SECONDS, false).offset).toBeCloseTo(1, 6)
    expect(glowMotion(CREEP_SECONDS * 2, false).offset).toBeCloseTo(-1, 6)
    for (const t of [0, 1, 3.3, 6.5, 20]) expect(glowMotion(t, true).offset).toBe(0)
    for (let t = 0; t < 30; t += 0.37) {
      expect(glowLevel(t)).toBeGreaterThanOrEqual(0.15)
      expect(glowLevel(t)).toBeLessThanOrEqual(1)
    }
  })

  it('with reduced motion the status words show the last step at once, and the glow stands still', () =>
    reducedMotion(async () => {
      const { request, answer } = held()
      setup(request)
      type('shoe')
      fireEvent.click(send())
      await wait(0)
      expect(((beams.at(-1)?.motion as () => { offset: number })()).offset).toBe(0)
      await act(async () => answer({ kind: 'plan', plan: samplePlan }))
      expect(chips()[1]).toBe('Writing “20% off”…')
      expect(editorCss).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-shimmer\s*{\s*animation:\s*none/)
    }))

  it('Stop cancels: the request is aborted and the box is back with the words', async () => {
    const { request, signals } = held()
    const onOpen = setup(request)
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(signals[0]?.aborted).toBe(true)
    expect(field().value).toBe('shoe')
    expect(document.querySelector('.dm-describe__box--busy')).toBeNull()
    expect(document.querySelector('.dm-start__main')?.hasAttribute('inert')).toBe(false)
    await wait(STEP_MS * 10)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('Stop while the words change also cancels', async () => {
    const { request, answer } = held()
    const onOpen = setup(request)
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    await act(async () => answer({ kind: 'plan', plan: samplePlan }))
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await wait(STEP_MS * 10)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('an error or a limit shows its kind line, and the templates still work', async () => {
    for (const line of [LINES.timeout, LINES.visitor, LINES.everyone, LINES.failed]) {
      const { request, answer } = held()
      const onOpen = setup(request)
      type('shoe')
      fireEvent.click(send())
      await wait(0)
      await act(async () => answer({ kind: 'error', line }))
      expect(screen.getByRole('alert').textContent).toBe(line)
      expect(document.querySelector('.dm-start__main--busy')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: /^Juicy burgers$/ }))
      expect(onOpen).toHaveBeenCalledTimes(1)
      // typing again takes the line away
      type('shoe 2')
      expect(screen.queryByRole('alert')).toBeNull()
      cleanup()
    }
  })

  it('the photo goes into a picture library in the browser and takes the template picture’s place', async () => {
    const make = vi.fn(async () => ({ width: 800, height: 600 }) as unknown as ImageBitmap)
    const library = new ImageLibrary(make)
    const { request, answer } = held()
    const onOpen = setup(request, { makeLibrary: () => library })
    const file = new File(['img'], 'red-shoe.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('Choose your product photo'), { target: { files: [file] } })
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    await act(async () => answer({ kind: 'plan', plan: samplePlan }))
    await wait(STEP_MS * 5)
    fireEvent.click(screen.getByRole('button', { name: 'Use this' }))
    const opened = onOpen.mock.calls[0]?.[0]
    expect(opened?.library).toBe(library)
    expect(opened?.files).toEqual([{ id: 'picture-1', blob: file }])
    expect(opened?.scene.objects.some((o) => o.kind === 'image' && o.imageId === 'picture-1')).toBe(true)
  })

  it('a custom size shows in the size chip and builds at that size', async () => {
    const { request, answer } = held()
    const onOpen = setup(request)
    fireEvent.click(screen.getByRole('button', { name: /^Size: / }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Custom size…' }))
    const win = within(screen.getByRole('dialog', { name: 'Custom size' }))
    fireEvent.change(win.getByLabelText('Width in pixels'), { target: { value: '1200' } })
    fireEvent.change(win.getByLabelText('Height in pixels'), { target: { value: '800' } })
    fireEvent.click(win.getByRole('button', { name: 'Use this size' }))
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    expect(request.mock.calls[0]?.[0].size).toBe('custom')
    expect(chips()[0]).toBe('1200 × 800')
    await act(async () => answer({ kind: 'plan', plan: samplePlan }))
    await wait(STEP_MS * 5)
    fireEvent.click(screen.getByRole('button', { name: 'Use this' }))
    expect(onOpen.mock.calls[0]?.[0].scene).toMatchObject({ width: 1200, height: 800 })
  })
})

describe('waiting longer and trying again (fake timers)', () => {
  it('keeps the first words for 15 s, then says it is taking a little longer, then goes back when it is done', async () => {
    const { request, answer } = held()
    setup(request)
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    const status = () => document.querySelector('.dm-describe__chip--status')?.textContent
    await wait(14_999)
    expect(status()).toContain(WAITING_STEP)
    await wait(1)
    expect(status()).toContain('Taking a little longer…')
    expect(status()).not.toContain(WAITING_STEP)
    await act(async () => answer({ kind: 'plan', plan: samplePlan }))
    expect(status()).not.toContain('Taking a little longer…')
  })

  it('a hung answer ends at 30 s with the kind line and a Try again button, and the prompt stays', async () => {
    const hanging: typeof fetch = (_u, init) => new Promise((_r, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))
    const calls: SetupAsk[] = []
    const request: Request = (ask, opts) => {
      calls.push(ask)
      return requestSetup(ask, { ...opts, fetchFn: hanging, visitor: 'visitor-1' })
    }
    setup(request)
    type('Sneakers 20% off')
    fireEvent.click(send())
    await wait(29_999)
    expect(screen.queryByRole('alert')).toBeNull()
    await wait(1)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('That took too long. Try again')
    expect(alert.textContent).not.toMatch(/\b(5\d\d|40\d|error|timeout|abort)/i)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(field().value).toBe('Sneakers 20% off')
    // one tap sends the same ask again
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await wait(0)
    expect(calls).toHaveLength(2)
    expect(calls[1]).toEqual(calls[0])
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.querySelector('.dm-describe__chip--status')).not.toBeNull()
  })

  it('the daily limits get no Try again button', async () => {
    const { request, answer } = held()
    setup(request)
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    await act(async () => answer({ kind: 'error', line: LINES.visitor }))
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })
})

describe('the result shows no earlier than 10 s after Send (James, 29 Nov)', () => {
  it('a quick answer waits for the 10 s; the stage opens at 10 s, not before', async () => {
    setLoadingFloor(MIN_LOADING_MS)
    const { request, answer } = held()
    setup(request)
    type('shoe')
    fireEvent.click(send())
    await wait(2_000)
    await act(async () => answer({ kind: 'plan', plan: samplePlan }))
    // the answer is here, but the loading goes on: the first words stay, then the steps run, and the stage waits for 10 s
    await wait(1_000)
    expect(document.querySelector('.dm-describe__chip--status')?.textContent).toContain(WAITING_STEP)
    await wait(6_000 + 900)
    expect(document.querySelector('.dm-rstage')).toBeNull()
    await wait(100 + 200)
    expect(document.querySelector('.dm-rstage')).not.toBeNull()
  })

  it('Stop works while the answer waits for the 10 s, and nothing opens afterwards', async () => {
    setLoadingFloor(MIN_LOADING_MS)
    const { request, answer } = held()
    setup(request)
    type('shoe')
    fireEvent.click(send())
    await wait(1_000)
    await act(async () => answer({ kind: 'plan', plan: samplePlan }))
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await wait(15_000)
    expect(document.querySelector('.dm-rstage')).toBeNull()
    expect(field().value).toBe('shoe')
  })

  it('an answer that was already slow is not held longer', async () => {
    setLoadingFloor(MIN_LOADING_MS)
    const { request, answer } = held()
    setup(request)
    type('shoe')
    fireEvent.click(send())
    await wait(12_000)
    await act(async () => answer({ kind: 'plan', plan: samplePlan }))
    await wait(STEP_MS * 6)
    expect(document.querySelector('.dm-rstage')).not.toBeNull()
  })

  it('shows "Stand-in AI" in development when the stand-in answered, and not for the real one', async () => {
    const { request, answer } = held()
    setup(request)
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    await act(async () => answer({ kind: 'plan', plan: samplePlan, standIn: true }))
    expect(screen.getByText('Stand-in AI')).toBeTruthy()
    cleanup()
    const real = held()
    setup(real.request)
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    await act(async () => real.answer({ kind: 'plan', plan: samplePlan }))
    expect(screen.queryByText('Stand-in AI')).toBeNull()
  })
})

