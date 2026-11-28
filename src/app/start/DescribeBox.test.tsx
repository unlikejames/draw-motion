// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../../render/testCtx'
import { ImageStore } from '../../render/imageStore'
import { ImageLibrary } from '../../editor/imageLibrary'
import editorCss from '../../editor/editor.css?raw'
import { buildFromRecipe } from '../../ai/buildFromRecipe'
import type { Recipe } from '../../ai/recipe'
import { LINES } from '../../ai/setupClient'
import type { SetupAsk, SetupOptions, SetupResult } from '../../ai/setupClient'
import { EXAMPLE_TICK_MS, PLACEHOLDER, STEP_MS, WAITING_STEP, statusSteps } from './DescribeBox'
import { EXAMPLE_PROMPTS, FADE_MS, HOLD_MS, TYPE_MS, exampleAt } from './examplePrompts'
import { CREEP_SECONDS, glowLevel, glowMotion } from './PromptGlow'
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

const recipe: Recipe = { size: 'reel', template: 'product-reveal', path: 'arc', feel: 'bounce', pauses: [], texts: ['20% off'] }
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
    expect(box).toMatch(/inset 0 0 0 1\.5px #b9a4f5/)
    expect(box).toMatch(/backdrop-filter:\s*blur\(30px\)/)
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

  it('at most 200 characters, with a counter from 170', () => {
    setup(held().request)
    expect(field().maxLength).toBe(200)
    type('x'.repeat(169))
    expect(document.querySelector('.dm-describe__count')).toBeNull()
    type('x'.repeat(185))
    expect(document.querySelector('.dm-describe__count')?.textContent).toBe('185/200')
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
    expect(rule('.dm-describe__chip--photo')).toMatch(/padding-left:\s*6px/)
    expect(rule('.dm-describe__thumb')).toMatch(/border-radius:\s*50%/)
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

  it('the size menu keeps each size\'s hint under it', () => {
    setup(held().request)
    fireEvent.click(screen.getByRole('button', { name: /^Size: / }))
    const reel = screen.getByRole('menuitemradio', { name: 'Reel 9:16' })
    expect(reel.textContent).toBe('Reel 9:16TikTok, Reels, Status')
    expect(document.getElementById(reel.getAttribute('aria-describedby') ?? '')?.textContent).toBe('TikTok, Reels, Status')
    expect(screen.getByRole('menuitemradio', { name: 'Post 4:5' }).textContent).toContain('IG & Facebook feed')
    expect(screen.getByRole('menuitemradio', { name: 'Wide 16:9' }).textContent).toContain('YouTube & websites')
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
  it('chips are 32 px pills, 10 px in on the left and 14 on the right, 6 apart, 16 px icons, Medium 13', () => {
    expect(token('--dm-chip-h')).toBe('32px')
    expect(token('--dm-chip-pad')).toBe('0 14px 0 10px')
    expect(token('--dm-chip-gap')).toBe('6px')
    expect(token('--dm-chip-icon')).toBe('16px')
    expect(token('--dm-chip-font')).toMatch(/^500 13px/)
    expect(token('--dm-pill')).toBe('999px')
    const chip = rule('.dm-describe__chip')
    for (const v of ['height:\\s*var\\(--dm-chip-h\\)', 'padding:\\s*var\\(--dm-chip-pad\\)', 'gap:\\s*var\\(--dm-chip-gap\\)', 'border-radius:\\s*var\\(--dm-pill\\)', 'font:\\s*var\\(--dm-chip-font\\)']) expect(chip).toMatch(new RegExp(v))
  })

  it('buttons: main 48 high Medium 15, small 32 high 0 12 px Medium 13; with an icon 4 px more on the right', () => {
    expect(token('--dm-btn-main-h')).toBe('48px')
    expect(token('--dm-btn-main-font')).toMatch(/^500 15px/)
    expect(token('--dm-btn-small-h')).toBe('32px')
    expect(token('--dm-btn-small-pad')).toBe('0 12px')
    expect(token('--dm-btn-small-font')).toMatch(/^500 13px/)
    expect(token('--dm-btn-icon-extra')).toBe('4px')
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

    await act(async () => answer({ kind: 'recipe', recipe }))
    expect(chips()).toEqual(['Reel 9:16', 'Drawing the path…'])
    await wait(STEP_MS)
    expect(chips()[1]).toBe('Picking the feel…')
    await wait(STEP_MS)
    expect(chips()[1]).toBe('Writing “20% off”…')
    expect(document.querySelectorAll('.dm-describe__chip')).toHaveLength(2)
    expect(onOpen).not.toHaveBeenCalled()
    await wait(STEP_MS)
    expect(onOpen).toHaveBeenCalledWith({ template: 'product-reveal', scene: buildFromRecipe(recipe, { size: { width: 1080, height: 1920 } }) })
  })

  it('the status words for a recipe with no text', () => {
    expect(statusSteps({ ...recipe, texts: [] })).toEqual(['Drawing the path…', 'Picking the feel…', 'Putting it together…'])
  })

  it('the glow runs only while the AI works: voice-glow, dither, its own colours, dark; the content above it', async () => {
    const { request, answer } = held()
    setup(request)
    expect(screen.queryByTestId('voice-beam')).toBeNull()
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    const beam = screen.getByTestId('voice-beam')
    expect(beam.className).toContain('dm-describe__box')
    const props = beams.at(-1) ?? {}
    expect([props.look, props.theme]).toEqual(['dither', 'dark'])
    expect(props).not.toHaveProperty('palette')
    expect(props).not.toHaveProperty('colors')
    expect(typeof props.level).toBe('function')
    const motion = (props.motion as () => { gather: number; offset: number })()
    expect(motion.gather).toBe(0)
    expect(rule('.dm-describe__content')).toMatch(/z-index:\s*5/)
    // it stops when the result arrives
    await act(async () => answer({ kind: 'recipe', recipe }))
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
      await act(async () => answer({ kind: 'recipe', recipe }))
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
    await act(async () => answer({ kind: 'recipe', recipe }))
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
      fireEvent.click(screen.getByRole('button', { name: /^Logo pop$/ }))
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
    await act(async () => answer({ kind: 'recipe', recipe }))
    await wait(STEP_MS * 5)
    const opened = onOpen.mock.calls[0]?.[0]
    expect(opened?.library).toBe(library)
    expect(opened?.files).toEqual([{ id: 'picture-1', blob: file }])
    expect(opened?.scene.objects.some((o) => o.kind === 'image' && o.imageId === 'picture-1')).toBe(true)
  })

  it('a custom size shows in the size chip and builds at that size', async () => {
    const { request, answer } = held()
    const onOpen = setup(request)
    fireEvent.click(screen.getByRole('button', { name: /^Size: / }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Custom…' }))
    const win = within(screen.getByRole('dialog', { name: 'Custom size' }))
    fireEvent.change(win.getByLabelText('Width in pixels'), { target: { value: '1200' } })
    fireEvent.change(win.getByLabelText('Height in pixels'), { target: { value: '800' } })
    fireEvent.click(win.getByRole('button', { name: 'Use this size' }))
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    expect(request.mock.calls[0]?.[0].size).toBe('custom')
    expect(chips()[0]).toBe('1200 × 800')
    await act(async () => answer({ kind: 'recipe', recipe }))
    await wait(STEP_MS * 5)
    expect(onOpen.mock.calls[0]?.[0].scene).toMatchObject({ width: 1200, height: 800 })
  })
})
