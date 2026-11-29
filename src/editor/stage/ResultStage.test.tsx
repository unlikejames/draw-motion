// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { forwardRef, useImperativeHandle } from 'react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildFromPlan } from '../../ai/buildFromPlan'
import { repairPlan } from '../../ai/plan'
import type { SetupAsk, SetupOptions, SetupResult } from '../../ai/setupClient'
import { LINES } from '../../ai/setupClient'
import { samplePlan } from '../../ai/testPlan'
import { MIN_LOADING_MS, setLoadingFloor } from '../../ai/useSlow'
import { contextFor } from '../../ai/sceneContext'
import { openStage } from '../../ai/versions'
import { ImageStore } from '../../render/imageStore'
import { createFakeCtx } from '../../render/testCtx'
import css from '../editor.css?raw'
import { WAVE_PALETTE } from '../canvas/SceneWave'
import { CHANGE_EXAMPLES, ResultStage, photoOf, sizeWords, stageScale } from './ResultStage'
import { stageBox } from './StagePlayer'
import { THUMB_W, thumbHeight } from './VersionsRail'

// voice-glow and distortion-waves draw with WebGL, which jsdom has not got: stand-ins that keep the props they were given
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
const waves: Record<string, unknown>[] = []
const played = vi.fn()
vi.mock('distortion-waves', () => ({
  DistortionWave: forwardRef((props: Record<string, unknown> & { children?: ReactNode; revealedContent?: ReactNode; className?: string }, ref) => {
    waves.push(props)
    useImperativeHandle(ref, () => ({ play: played, reverse: vi.fn(), reset: vi.fn(), prepare: async () => undefined, element: null, controller: null }))
    return (
      <div className={props.className} data-testid="stage-wave">
        {props.children}
        {props.revealedContent}
      </div>
    )
  }),
}))

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  beams.length = 0
  waves.length = 0
  played.mockClear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const frame = { width: 1080, height: 1920 }
const v1 = buildFromPlan(repairPlan(samplePlan, { ...frame, hasPhoto: false }).plan, { size: frame })
const planV2 = { ...samplePlan, duration: 8 }

/** A request that waits until the test answers it, and notes the signal it was given. */
function held() {
  let answer: (r: SetupResult) => void = () => undefined
  const asks: SetupAsk[] = []
  const signals: (AbortSignal | undefined)[] = []
  const request = vi.fn(
    (ask: SetupAsk, opts?: SetupOptions) =>
      new Promise<SetupResult>((resolve) => {
        asks.push(ask)
        signals.push(opts?.signal)
        answer = resolve
        opts?.signal?.addEventListener('abort', () => resolve({ kind: 'stopped' }))
      }),
  )
  return { request, asks, signals, answer: (r: SetupResult) => answer(r) }
}

function open(over: Partial<Parameters<typeof ResultStage>[0]> = {}) {
  const h = held()
  const onUse = vi.fn()
  const onClose = vi.fn()
  render(<ResultStage scene={v1} plan={samplePlan} images={new ImageStore()} onUse={onUse} onClose={onClose} request={h.request} {...over} />)
  return { ...h, onUse, onClose }
}

const type = (text: string) => fireEvent.change(screen.getByLabelText('Ask for a change'), { target: { value: text } })
const sendButton = () => screen.getByRole('button', { name: 'Make a new version' })
const rail = () => within(screen.getByRole('list', { name: 'Versions' }))
const settle = () => act(async () => void (await Promise.resolve()))

async function makeVersion2(h: ReturnType<typeof held>) {
  type('Make it slower')
  fireEvent.click(sendButton())
  await settle()
  await act(async () => h.answer({ kind: 'plan', plan: planV2 }))
}

describe('the result stage: 06 AI result', () => {
  it('opens with the scene as version 1: heading, Use this, the x, the rail, the bar', () => {
    open()
    expect(screen.getByRole('dialog', { name: "Here's your post" })).toBeTruthy()
    expect(screen.getByText('Version 1 · press play to watch it move')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Use this' }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
    expect(rail().getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Version 1'])
    expect(rail().getByRole('button', { name: 'Version 1' }).getAttribute('aria-current')).toBe('true')
    expect(screen.getByRole('img', { name: 'Your post, playing' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    expect(screen.getByRole('timer').textContent).toMatch(/^0:00 \/ 0:06$/)
  })

  it('the heading is for screen readers only (Figma keeps the frame empty)', () => {
    open()
    expect(screen.getByRole('heading', { name: "Here's your post" }).parentElement?.className).toMatch(/dm-visually-hidden/)
  })

  it('the chips: the photo with its x leaves it out of the next version; the size menu picks its shape', async () => {
    const photo = { imageId: 'shoe', width: 800, height: 600, fileName: 'sneaker.png' }
    const withPhoto = buildFromPlan(repairPlan(samplePlan, { ...frame, hasPhoto: true }).plan, { size: frame, photo })
    const h = open({ scene: withPhoto })
    expect(screen.getByText('sneaker.png')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Size: Reel 9:16' }).getAttribute('aria-haspopup')).toBe('menu')
    fireEvent.click(screen.getByRole('button', { name: 'Remove sneaker.png' }))
    expect(screen.queryByText('sneaker.png')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Size: Reel 9:16' }))
    // three formats, no Custom size on the stage
    expect(screen.getAllByRole('menuitemradio').map((r) => r.textContent)).toEqual(['Reel 9:16', 'Post 4:5', 'Wide 16:9'])
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Post 4:5' }))
    expect(screen.getByRole('button', { name: 'Size: Post 4:5' })).toBeTruthy()
    type('Make it a bit slower')
    fireEvent.click(sendButton())
    await settle()
    expect(h.asks[0]?.hasPhoto).toBe(false)
    await act(async () => h.answer({ kind: 'plan', plan: planV2 }))
    fireEvent.click(screen.getByRole('button', { name: 'Use this' }))
    const used = h.onUse.mock.calls[0]?.[0] as { width: number; height: number; objects: { kind: string }[] }
    expect([used.width, used.height]).toEqual([1080, 1350])
    expect(used.objects.some((o) => o.kind === 'image')).toBe(false)
  })

  it('the play button pauses and plays it again', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
  })

  it('rotating change examples in the empty bar; Tab takes the one showing', () => {
    open()
    expect(CHANGE_EXAMPLES).toEqual(['Make it a bit slower', 'Put the price bigger', 'Use my brand colours'])
    expect(document.querySelector('.dm-describe__example')?.textContent ?? '').not.toBe('')
    expect(sendButton().hasAttribute('disabled')).toBe(true)
    type('Put the price bigger')
    expect(document.querySelector('.dm-describe__example')).toBeNull()
    expect(sendButton().hasAttribute('disabled')).toBe(false)
  })

  it('"Use this" hands over the version that shows; the x and Escape close and change nothing', () => {
    const { onUse, onClose } = open()
    fireEvent.click(screen.getByRole('button', { name: 'Use this' }))
    expect(onUse).toHaveBeenCalledWith(v1)
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(onUse).toHaveBeenCalledTimes(1)
  })
})

describe('the result stage: 07 making version 2', () => {
  it('while a version is made: blurred stage, the pill, a loading tile, Stop, the glow, Use this off', async () => {
    const h = open()
    type('Make it slower')
    fireEvent.click(sendButton())
    await settle()
    expect(h.asks).toHaveLength(1)
    expect(h.asks[0]).toMatchObject({ prompt: 'Make it slower', size: 'custom', hasPhoto: false })
    // the current version goes with it as its plan, never a picture
    expect(JSON.parse(h.asks[0]?.context ?? '{}')).toEqual(samplePlan)
    expect(screen.getByRole('dialog', { name: 'Making version 2…' })).toBeTruthy()
    expect(screen.getByText('Version 1 stays, so you can always go back')).toBeTruthy()
    const pill = screen.getByRole('status')
    expect(pill.textContent).toBe('Drawing version 2Cancel')
    expect(pill.querySelector('.dm-diamond')).not.toBeNull()
    expect(document.querySelector('.dm-rstage__veil')).not.toBeNull()
    expect(rail().getByRole('img', { name: 'Version 2, being made' }).querySelector('.dm-diamond')).not.toBeNull()
    expect(rail().getByRole('button', { name: 'Version 1' }).hasAttribute('disabled')).toBe(true)
    // Figma 07: the ring moves to the loading tile; version 1 keeps only its thin edge
    expect(rail().getByRole('button', { name: 'Version 1' }).className).not.toMatch(/--on/)
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Make a new version' })).toBeNull()
    expect(screen.getByTestId('voice-beam')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Use this' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('Cancel stops it: nothing new, version 1 still shown, the answer that comes later is ignored', async () => {
    const h = open()
    type('Make it slower')
    fireEvent.click(sendButton())
    await settle()
    fireEvent.click(within(screen.getByRole('status')).getByRole('button', { name: 'Cancel' }))
    expect(h.signals[0]?.aborted).toBe(true)
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByTestId('voice-beam')).toBeNull()
    await act(async () => h.answer({ kind: 'plan', plan: planV2 }))
    expect(rail().getAllByRole('button')).toHaveLength(1)
    expect(screen.getByRole('dialog', { name: "Here's your post" })).toBeTruthy()
    // the words stay, so it can be sent again
    expect((screen.getByLabelText('Ask for a change') as HTMLTextAreaElement).value).toBe('Make it slower')
  })

  it('the Stop button does the same as Cancel', async () => {
    const h = open()
    type('Make it slower')
    fireEvent.click(sendButton())
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(h.signals[0]?.aborted).toBe(true)
    expect(screen.getByRole('button', { name: 'Make a new version' })).toBeTruthy()
    expect(rail().getAllByRole('button')).toHaveLength(1)
  })

  it('the x while a version is made cancels it and closes', async () => {
    const h = open()
    type('Make it slower')
    fireEvent.click(sendButton())
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(h.signals[0]?.aborted).toBe(true)
    expect(h.onClose).toHaveBeenCalledTimes(1)
    expect(h.onUse).not.toHaveBeenCalled()
  })

  it('a new version arrives with a vertical distortion wave in the Figma palette; the old one stays in the rail', async () => {
    const h = open()
    await makeVersion2(h)
    expect(rail().getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Version 1', 'Version 2'])
    expect(rail().getByRole('button', { name: 'Version 2' }).getAttribute('aria-current')).toBe('true')
    expect(screen.getByRole('dialog', { name: "Here's your post" })).toBeTruthy()
    expect(screen.getByText('Version 2 · press play to watch it move')).toBeTruthy()
    const wave = waves.at(-1) ?? {}
    expect(wave.type).toBe('vertical')
    expect(wave.palette).toBe(WAVE_PALETTE)
    expect(wave.reducedMotion).toBe('system')
    expect(typeof wave.onFinish).toBe('function')
    expect(played).toHaveBeenCalled()
    // the wave ends: the new version plays on its own and the wave is gone
    await act(async () => (wave.onFinish as (r: boolean) => void)(true))
    expect(screen.queryByTestId('stage-wave')).toBeNull()
    expect(screen.getByRole('timer').textContent).toMatch(/\/ 0:08$/)
    expect(screen.getByLabelText('Ask for a change')).toBeTruthy()
    expect((screen.getByLabelText('Ask for a change') as HTMLTextAreaElement).value).toBe('')
  })

  it('"Use this" after a new version hands over version 2; clicking version 1 shows it first', async () => {
    const h = open()
    await makeVersion2(h)
    fireEvent.click(screen.getByRole('button', { name: 'Use this' }))
    expect(h.onUse).toHaveBeenLastCalledWith(expect.objectContaining({ duration: 8 }))
    fireEvent.click(rail().getByRole('button', { name: 'Version 1' }))
    expect(rail().getByRole('button', { name: 'Version 1' }).getAttribute('aria-current')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Use this' }))
    expect(h.onUse).toHaveBeenLastCalledWith(v1)
  })

  it('the next change is made from the version that shows, as its plan', async () => {
    const h = open()
    await makeVersion2(h)
    type('Put the price bigger')
    fireEvent.click(sendButton())
    await settle()
    expect(h.asks).toHaveLength(2)
    expect(JSON.parse(h.asks[1]?.context ?? '{}').duration).toBe(8)
    expect(screen.getByRole('status').textContent).toBe('Drawing version 3Cancel')
  })

  it('an error shows its kind line and adds no version; a plan with nothing to draw is an error, not a template', async () => {
    const h = open()
    type('Make it slower')
    fireEvent.click(sendButton())
    await settle()
    await act(async () => h.answer({ kind: 'error', line: LINES.timeout }))
    expect(screen.getByRole('alert').textContent).toBe(LINES.timeout)
    expect(rail().getAllByRole('button')).toHaveLength(1)
    fireEvent.click(sendButton())
    await settle()
    // only a photo, and there is no photo: nothing is left to draw
    const onlyPhoto = { ...samplePlan, objects: samplePlan.objects.filter((o) => o.kind === 'photo') }
    await act(async () => h.answer({ kind: 'plan', plan: onlyPhoto }))
    expect(screen.getByRole('alert').textContent).toContain(LINES.retry)
    expect(rail().getAllByRole('button')).toHaveLength(1)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('with reduced motion the new version appears at once, without the wave; the glow stops creeping', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: /reduce/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }))
    const h = open()
    await makeVersion2(h)
    expect(screen.queryByTestId('stage-wave')).toBeNull()
    expect(waves).toHaveLength(0)
    expect(rail().getByRole('button', { name: 'Version 2' }).getAttribute('aria-current')).toBe('true')
    expect(screen.getByRole('timer').textContent).toMatch(/\/ 0:08$/)
  })

  it('without ResizeObserver (the wave cannot run) the new version still appears at once', async () => {
    vi.stubGlobal('ResizeObserver', undefined)
    const h = open()
    await makeVersion2(h)
    expect(screen.queryByTestId('stage-wave')).toBeNull()
    expect(screen.getByRole('timer').textContent).toMatch(/\/ 0:08$/)
  })
})

describe('the numbers, from Figma 06 and 07', () => {
  it('a Reel gets 394 x 700; a rail tile is 52 x 89; other shapes keep their shape', () => {
    expect(stageBox({ width: 1080, height: 1920 })).toEqual({ width: 394, height: 700 })
    expect(stageBox({ width: 1920, height: 1080 })).toEqual({ width: 760, height: 428 })
    expect([THUMB_W, thumbHeight({ width: 1080, height: 1920 })]).toEqual([52, 89])
    expect(thumbHeight({ width: 1920, height: 1080 })).toBe(29)
  })

  it('the stage shrinks with a small window and never grows', () => {
    expect(stageScale(1440, 1024)).toBe(1)
    expect(stageScale(2560, 1600)).toBe(1)
    expect(stageScale(1430, 757)).toBeCloseTo(757 / 1024, 6)
    expect(stageScale(100, 100)).toBe(0.4)
  })

  it('words for the size chip and the photo come from the scene', () => {
    expect(sizeWords({ width: 1080, height: 1920 })).toBe('Reel 9:16')
    expect(sizeWords({ width: 1080, height: 1350 })).toBe('Post 4:5')
    expect(sizeWords({ width: 1920, height: 1080 })).toBe('Wide 16:9')
    expect(sizeWords({ width: 1200, height: 800 })).toBe('1200 × 800')
    expect(photoOf(v1)).toBeUndefined()
    const withPhoto = buildFromPlan(repairPlan(samplePlan, { ...frame, hasPhoto: true }).plan, { size: frame, photo: { imageId: 'p1', width: 800, height: 600, fileName: 'shoe.png' } })
    expect(photoOf(withPhoto)).toMatchObject({ imageId: 'p1', fileName: 'shoe.png' })
  })

  it('the stylesheet has the values read from Figma', () => {
    const rule = (sel: string) => new RegExp(`\\n${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*{([^}]*)}`).exec(css)?.[1] ?? ''
    expect(rule('.dm-rstage__scrim')).toMatch(/rgb\(18 15 15 \/ 90%\)[\s\S]*blur\(10px\)/)
    expect(rule('.dm-rstage__col')).toMatch(/width:\s*1440px[\s\S]*height:\s*1024px/)
    // the heading frame (400:15799) is empty in Figma 06 and 07: no visible heading rule
    expect(rule('.dm-rstage__heading')).toBe('')
    expect(rule('.dm-rail__item')).toMatch(/inset 0 0 0 1px rgb\(255 255 255 \/ 15%\)/)
    expect(rule('.dm-rstage__actions')).toMatch(/right:\s*32px[\s\S]*top:\s*30px[\s\S]*gap:\s*10px/)
    expect(rule('.dm-rstage__use')).toMatch(/--h:\s*39px[\s\S]*#6b3fd8[\s\S]*font:\s*600 14px/)
    expect(rule('.dm-rstage__use:disabled')).toMatch(/opacity:\s*0\.4/)
    expect(rule('.dm-rstage__close')).toMatch(/width:\s*40px[\s\S]*height:\s*40px[\s\S]*border-radius:\s*12px[\s\S]*rgb\(255 255 255 \/ 8%\)/)
    expect(rule('.dm-rstage__box')).toMatch(/top:\s*92px/)
    expect(rule('.dm-rstage__rail')).toMatch(/left:\s*-80px/)
    expect(rule('.dm-rstage__result')).toMatch(/border-radius:\s*28px[\s\S]*0 24px 60px 0 rgb\(0 0 0 \/ 50%\)/)
    expect(rule('.dm-rail')).toMatch(/gap:\s*10px/)
    expect(rule('.dm-rail__item--on')).toMatch(/inset 0 0 0 2px #6b3fd8/)
    expect(rule('.dm-rail__item--making')).toMatch(/rgb\(255 255 255 \/ 6%\)[\s\S]*inset 0 0 0 2px #6b3fd8/)
    expect(rule('.dm-rstage__veil')).toMatch(/rgb\(20 15 13 \/ 35%\)[\s\S]*blur\(14px\)/)
    expect(rule('.dm-rstage__pill')).toMatch(/left:\s*calc\(50% - 120px\)/)
    expect(rule('.dm-stagebar .dm-describe__send--stop')).toMatch(/#6b3fd8[\s\S]*0 4px 12px 0 rgb\(107 64 217 \/ 45%\)/)
    expect(rule('.dm-stageplayer__controls')).toMatch(/gap:\s*12\.5px[\s\S]*padding:\s*0 16\.3px 15\.6px 18\.75px/)
    expect(rule('.dm-rstage__pill')).toMatch(/gap:\s*12px[\s\S]*height:\s*46px[\s\S]*padding:\s*0 16px[\s\S]*rgb\(26 23 23 \/ 85%\)/)
    expect(rule('.dm-rstage__cancel')).toMatch(/#a8a39e[\s\S]*font:\s*500 13px/)
    expect(rule('.dm-stagebar')).toMatch(/top:\s*864px[\s\S]*width:\s*720px/)
  })
})

describe('waiting longer and trying again (fake timers)', () => {
  it('the pill keeps "Drawing version 2" for 15 s, then says it is taking a little longer', async () => {
    vi.useFakeTimers()
    try {
      open()
      type('Make it slower')
      fireEvent.click(sendButton())
      await settle()
      const pill = () => document.querySelector('.dm-rstage__pilltext')?.textContent
      expect(pill()).toBe('Drawing version 2')
      await act(() => vi.advanceTimersByTimeAsync(14_999))
      expect(pill()).toBe('Drawing version 2')
      await act(() => vi.advanceTimersByTimeAsync(1))
      expect(pill()).toBe('Taking a little longer…')
    } finally {
      vi.useRealTimers()
    }
  })

  it('a failed or timed-out version shows the kind line and Try again sends the same words again', async () => {
    const h = open()
    type('Make it slower')
    fireEvent.click(sendButton())
    await settle()
    await act(async () => h.answer({ kind: 'error', line: LINES.timeout, retry: true }))
    expect(screen.getByRole('alert').textContent).toContain('That took too long. Try again')
    expect((screen.getByLabelText('Ask for a change') as HTMLTextAreaElement).value).toBe('Make it slower')
    expect(rail().getAllByRole('button')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await settle()
    expect(h.request).toHaveBeenCalledTimes(2)
    expect(h.request.mock.calls[1]?.[0]).toEqual(h.request.mock.calls[0]?.[0])
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('the new version shows no earlier than 10 s after Send (James, 29 Nov)', () => {
  const versions = () => rail().getAllByRole('button').length
  it('a quick answer is held until 10 s; Cancel works while it is held', async () => {
    vi.useFakeTimers()
    setLoadingFloor(MIN_LOADING_MS)
    try {
      const h = open()
      type('Make it slower')
      fireEvent.click(sendButton())
      await settle()
      await act(() => vi.advanceTimersByTimeAsync(2_000))
      await act(async () => h.answer({ kind: 'plan', plan: planV2 }))
      await act(() => vi.advanceTimersByTimeAsync(7_900))
      expect(versions()).toBe(1)
      await act(() => vi.advanceTimersByTimeAsync(200))
      expect(versions()).toBe(2)

      // a second one, cancelled while it waits for the 10 s
      type('Make it bigger')
      fireEvent.click(sendButton())
      await settle()
      await act(() => vi.advanceTimersByTimeAsync(1_000))
      await act(async () => h.answer({ kind: 'plan', plan: planV2 }))
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await act(() => vi.advanceTimersByTimeAsync(15_000))
      expect(versions()).toBe(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('an answer that already took 10 s or more shows at once', async () => {
    vi.useFakeTimers()
    setLoadingFloor(MIN_LOADING_MS)
    try {
      const h = open()
      type('Make it slower')
      fireEvent.click(sendButton())
      await settle()
      await act(() => vi.advanceTimersByTimeAsync(12_000))
      await act(async () => h.answer({ kind: 'plan', plan: planV2 }))
      await act(() => vi.advanceTimersByTimeAsync(0))
      expect(versions()).toBe(2)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('Edit with AI sends the whole plan with its concept (29 Nov)', () => {
  it('the context is the plan as JSON, concept first, not a summary', async () => {
    const h = open()
    type('Make it slower')
    fireEvent.click(sendButton())
    await settle()
    const ctx = h.asks[0]?.context ?? ''
    expect(JSON.parse(ctx)).toEqual(samplePlan)
    expect(ctx.startsWith('{"concept"')).toBe(true)
    expect(contextFor(openStage(v1, samplePlan).versions[0]!)).toBe(JSON.stringify(samplePlan))
  })

  it('shows "Stand-in AI" for an answer from the stand-in designer (development only)', async () => {
    const h = open()
    type('Make it slower')
    fireEvent.click(sendButton())
    await settle()
    await act(async () => h.answer({ kind: 'plan', plan: planV2, standIn: true }))
    expect(screen.getByText('Stand-in AI')).toBeTruthy()
  })
})

