// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../../render/testCtx'
import { ImageStore } from '../../render/imageStore'
import { ImageLibrary } from '../../editor/imageLibrary'
import editorCss from '../../editor/editor.css?raw'
import { buildFromRecipe } from '../../ai/buildFromRecipe'
import type { Recipe } from '../../ai/recipe'
import { LINES } from '../../ai/setupClient'
import type { SetupAsk, SetupOptions, SetupResult } from '../../ai/setupClient'
import { PLACEHOLDER, PRIVACY_LINE, STATUS_LINE, STEP_MS, SUGGESTIONS, WAITING_STEP, stepsFor } from './DescribeBox'
import { StartScreen } from './StartScreen'
import type { Opened } from './StartScreen'

const recipe: Recipe = { size: 'reel', template: 'product-reveal', path: 'arc', feel: 'bounce', pauses: [], texts: ['20% off'] }
type Request = (ask: SetupAsk, opts?: SetupOptions) => Promise<SetupResult>

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1440 })
  vi.useFakeTimers()
  URL.createObjectURL = vi.fn(() => 'blob:photo')
  URL.revokeObjectURL = vi.fn()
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
const steps = () => [...document.querySelectorAll('.dm-describe__steps li')].map((li) => li.textContent)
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
const rule = (sel: string) => [...editorCss.matchAll(new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*{([^}]*)}`, 'g'))].map((m) => m[1]).join('\n')

describe('Describe it: empty and typed (Figma 360:7868, 362:7771)', () => {
  it('the send button is pale until there are words; Enter sends', async () => {
    const { request } = held()
    setup(request)
    expect(field().placeholder).toBe(PLACEHOLDER)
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

  it('the privacy line shows under the box, also while it sets up', async () => {
    setup(held().request)
    expect(screen.getByText(PRIVACY_LINE).className).toBe('dm-describe__privacy')
    expect(PRIVACY_LINE).toBe("What you type is sent to Google's Gemini AI to set up your post. Your photo stays on your device.")
    type('shoe')
    fireEvent.click(send())
    await wait(0)
    expect(screen.getByText(PRIVACY_LINE)).toBeTruthy()
    expect(rule('.dm-describe__privacy')).toMatch(/font:\s*400 11px/)
  })

  it('"Try:" chips fill the box', () => {
    setup(held().request)
    expect(screen.getByText('Try:')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: SUGGESTIONS[1] }))
    expect(field().value).toBe('Jollof rice, ₦3,500 a plate')
    expect(document.activeElement).toBe(field())
  })

  it('at most 200 characters, with a counter from 170', () => {
    setup(held().request)
    expect(field().maxLength).toBe(200)
    type('x'.repeat(169))
    expect(document.querySelector('.dm-describe__count')).toBeNull()
    type('x'.repeat(185))
    expect(document.querySelector('.dm-describe__count')?.textContent).toBe('185/200')
  })

  it('the photo chip shows the picked photo with a remove x; the photo is never sent, only that there is one', async () => {
    const { request } = held()
    setup(request)
    expect(screen.getByRole('button', { name: 'Add your product photo' })).toBeTruthy()
    const file = new File(['img'], 'sneaker.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('Choose your product photo'), { target: { files: [file] } })
    expect(screen.getByText('sneaker.png')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Add your product photo' })).toBeNull()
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
})

describe('Describe it: setting up (Figma 362:7971)', () => {
  it('lavender edge, the steps one by one, the status line, templates at 35%; then the editor opens with the built scene', async () => {
    const { request, answer } = held()
    const onOpen = setup(request)
    type('New sneakers, 20% off, make it bouncy')
    fireEvent.click(send())
    await wait(0)
    expect(document.querySelector('.dm-describe__box--busy')).not.toBeNull()
    expect(rule('.dm-describe__box--busy')).toMatch(/inset 0 0 0 2px #b9a4f5/)
    expect(screen.getByRole('status').textContent).toBe(STATUS_LINE)
    expect(screen.queryByText('Try:')).toBeNull()
    expect(steps()).toEqual([WAITING_STEP])
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Set it up' })).toBeNull()
    const main = document.querySelector('.dm-start__main') as HTMLElement
    expect(main.className).toContain('dm-start__main--busy')
    expect(main.hasAttribute('inert')).toBe(true)
    expect(rule('.dm-start__main--busy')).toMatch(/opacity:\s*0?\.35/)

    await act(async () => answer({ kind: 'recipe', recipe }))
    expect(steps()).toEqual(['Reel 9:16'])
    await wait(STEP_MS)
    expect(steps()).toEqual(['Reel 9:16', 'Arc path'])
    await wait(STEP_MS * 2)
    expect(steps()).toEqual(['Reel 9:16', 'Arc path', 'Bounce feel', 'Writing “20% off”…'])
    expect(document.querySelectorAll('.dm-describe__chip--done')).toHaveLength(3)
    expect(document.querySelectorAll('.dm-describe__chip--working')).toHaveLength(1)
    expect(onOpen).not.toHaveBeenCalled()
    await wait(STEP_MS)
    expect(onOpen).toHaveBeenCalledWith({ template: 'product-reveal', scene: buildFromRecipe(recipe, { size: { width: 1080, height: 1920 } }) })
  })

  it('with reduced motion the steps show all at once', async () => {
    const before = window.matchMedia
    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: (q: string) => ({ matches: q.includes('reduce'), media: q }) })
    try {
      const { request, answer } = held()
      setup(request)
      type('shoe')
      fireEvent.click(send())
      await wait(0)
      await act(async () => answer({ kind: 'recipe', recipe }))
      expect(steps()).toHaveLength(4)
    } finally {
      Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: before })
    }
  })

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
    expect(screen.getByText('Try:')).toBeTruthy()
    await wait(STEP_MS * 10)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('Stop while the steps show also cancels', async () => {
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
      fireEvent.click(screen.getByRole('button', { name: /^Logo pop,/ }))
      expect(onOpen).toHaveBeenCalledTimes(1)
      // typing again brings the "Try:" chips back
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

  it('a custom size shows as its own first step and builds at that size', async () => {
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
    await act(async () => answer({ kind: 'recipe', recipe }))
    expect(steps()[0]).toBe('Custom 1200 × 800')
    await wait(STEP_MS * 5)
    expect(onOpen.mock.calls[0]?.[0].scene).toMatchObject({ width: 1200, height: 800 })
  })

  it('steps take the chip size', () => {
    expect(stepsFor(recipe, { kind: 'format', id: 'wide' })[0]).toBe('Wide 16:9')
  })
})
