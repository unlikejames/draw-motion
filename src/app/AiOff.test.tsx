// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { forwardRef, useImperativeHandle } from 'react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aiEnabled, setAiOverride } from '../config'
import { Editor } from '../editor/Editor'
import { makeSampleScene } from '../editor/sampleScene'
import { ImageStore } from '../render/imageStore'
import { createFakeCtx } from '../render/testCtx'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { buildTemplate } from '../templates/templates'
import { StartScreen } from './start/StartScreen'
import type { Opened } from './start/StartScreen'

vi.mock('voice-glow', () => ({
  VoiceBeam: (props: { children: ReactNode; className?: string }) => <div className={props.className}>{props.children}</div>,
}))
vi.mock('distortion-waves', () => ({
  DistortionWave: forwardRef((props: { children?: ReactNode; revealedContent?: ReactNode }, ref) => {
    useImperativeHandle(ref, () => ({ play: vi.fn(), reverse: vi.fn(), reset: vi.fn(), prepare: async () => undefined, element: null, controller: null }))
    return <div>{props.children}</div>
  }),
}))

// AI_ENABLED off (James, 2 Dec): the app as it ships. testSetup forces it on for the AI tests; here it is forced off.
beforeEach(() => {
  setAiOverride(false)
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1440 })
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: /reduce/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

/** Every word an AI feature puts on screen. */
const AI_WORDS = /\bAI\b|Describe your post|Set it up|Add your product photo|Edit with AI|Change it with AI|Taking a little longer|Stand-in|Reading your words/i

describe('the flag', () => {
  it('is off unless VITE_AI_ENABLED is the text "true"', () => {
    setAiOverride(null)
    for (const value of [undefined, '', 'false', '0', 'TRUE', 'yes']) {
      vi.stubEnv('VITE_AI_ENABLED', value as string)
      expect(aiEnabled(), String(value)).toBe(false)
    }
    vi.stubEnv('VITE_AI_ENABLED', 'true')
    expect(aiEnabled()).toBe(true)
  })
})

describe('start screen with the AI off', () => {
  function setup() {
    const onOpen = vi.fn<(o: Opened) => void>()
    const request = vi.fn()
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    render(<StartScreen onOpen={onOpen} images={new ImageStore()} request={request} />)
    return { onOpen, request, fetchSpy }
  }

  it('shows no AI: no prompt box, no photo chip, no glow, no loader, nothing that says AI', () => {
    setup()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(document.querySelector('.dm-describe, .dm-describe__box, [data-testid="voice-beam"], .dm-diamond')).toBeNull()
    expect(document.body.textContent ?? '').not.toMatch(AI_WORDS)
    expect(screen.getByRole('heading', { level: 1, name: 'What are you making today?' }).querySelector('.dm-visually-hidden')?.textContent).toBe('What are you making today?')
  })

  it('the size row is part of the band: three formats and Custom size…, Reel picked, as one radio group', () => {
    setup()
    const group = screen.getByRole('radiogroup', { name: 'Size' })
    const options = within(group).getAllByRole('radio')
    expect(options.map((o) => o.textContent)).toEqual(['Reel 9:16', 'Post 4:5', 'Wide 16:9', 'Custom size…'])
    expect(options.map((o) => o.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false', 'false'])
    expect(document.querySelector('.dm-start__band')?.contains(group)).toBe(true)
  })

  it('works end to end: pick a size, pick a template or Blank; it opens at that size, and nothing calls /api/setup', () => {
    const { onOpen, request, fetchSpy } = setup()
    fireEvent.click(screen.getByRole('radio', { name: 'Wide 16:9' }))
    expect(screen.getByRole('radio', { name: 'Wide 16:9' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: /^Fresh kicks$/ }))
    expect(onOpen).toHaveBeenCalledWith({ template: 'drop', scene: buildTemplate('drop', 'wide') })
    fireEvent.click(screen.getByRole('radio', { name: 'Post 4:5' }))
    fireEvent.click(screen.getByRole('button', { name: /^Blank canvas$/ }))
    expect(onOpen.mock.calls[1]?.[0].scene).toMatchObject({ width: 1080, height: 1350, paths: [], objects: [] })
    expect(request).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('Custom size… opens the Custom size window, and its size shows in the row', () => {
    setup()
    fireEvent.click(screen.getByRole('radio', { name: 'Custom size…' }))
    const win = within(screen.getByRole('dialog', { name: 'Custom size' }))
    fireEvent.change(win.getByLabelText('Width in pixels'), { target: { value: '1200' } })
    fireEvent.click(win.getByRole('button', { name: 'Use this size' }))
    expect(screen.queryByRole('dialog', { name: 'Custom size' })).toBeNull()
    expect(screen.getByRole('radio', { checked: true }).textContent).toMatch(/1200 × /)
  })

  it('the band keeps its place: the title and the size row sit inside it, with no empty prompt-box space', () => {
    setup()
    const band = document.querySelector('.dm-start__band')
    expect(band?.classList.contains('dm-start__band--plain')).toBe(true)
    expect(band?.querySelector('.dm-start__title')).not.toBeNull()
    expect(band?.querySelector('.dm-sizepicker')).not.toBeNull()
  })
})

describe('editor with the AI off', () => {
  function setup() {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const store = createEditorStore(makeSampleScene())
    render(
      <EditorStoreProvider store={store}>
        <Editor loadImages={() => Promise.resolve()} />
      </EditorStoreProvider>,
    )
    return { store, fetchSpy }
  }

  it('the top bar is Undo, Redo, a line, Add image, Add text, Add shape, a line, Export: no Edit with AI, and no stage', () => {
    const { fetchSpy } = setup()
    const bar = screen.getByRole('banner', { name: 'Top bar' })
    expect(within(bar).queryByRole('button', { name: 'Edit with AI' })).toBeNull()
    expect(within(bar).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Undo', 'Redo', 'Save project', 'Add image', 'Add text', 'Add shape', 'Export'])
    expect(document.querySelector('.dm-rstage')).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('the Scene card has no Change it with AI, and nothing on screen says AI', () => {
    const { store } = setup()
    act(() => store.getState().selectPath(null))
    expect(screen.getByRole('heading', { level: 2, name: 'Scene 1' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Change it with AI' })).toBeNull()
    expect(document.body.textContent ?? '').not.toMatch(AI_WORDS)
  })

  it('no wave until a scene is added (the wave itself plays with or without the AI, James 2 Dec)', () => {
    setup()
    expect(document.querySelector('.dm-scene-wave')).toBeNull()
  })
})
