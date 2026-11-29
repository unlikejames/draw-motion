import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ChangeEvent, KeyboardEvent } from 'react'
import { PROMPT_MAX, cleanPrompt } from '../../ai/limits'
import type { Plan } from '../../ai/plan'
import { LINES, requestSetup } from '../../ai/setupClient'
import { fileToJpeg } from '../../ai/photoJpeg'
import { SLOW_LINE, useSlow, waitForFloor } from '../../ai/useSlow'
import type { SetupAsk, SetupOptions, SetupResult } from '../../ai/setupClient'
import { prefersReducedMotion } from '../../editor/ScenePreview'
import type { FormatId } from '../../render/scene'
import { DiamondLoader } from '../../ui/DiamondLoader'
import type { Size } from './customSize'
import { EXAMPLE_PROMPTS, exampleAt } from './examplePrompts'
import { ErrorLine } from './ErrorLine'
import { StandInLabel } from './StandInLabel'
import { PromptGlow } from './PromptGlow'
import { SIZE_MENU, SizeMenu } from './SizeMenu'
import arrowIcon from './assets/describe/arrow.svg'
import chevronIcon from './assets/describe/chevron-light.svg'
import doneIcon from './assets/describe/done16.svg'
import ghost from './assets/describe/ghost.svg'
import photoIcon from './assets/describe/photo-light.svg'
import removeIcon from './assets/describe/remove-light.svg'
import sizeIcon from './assets/describe/size-light.svg'

/** The size the chip has picked: one of the formats, or the visitor's own size. It also sizes the template tiles. */
export type SizeChoice = { kind: 'format'; id: FormatId } | { kind: 'custom'; size: Size }

/** The size words (the size menu's rows are in SizeMenu.tsx, Figma 449:9269). */
export const SIZE_OPTIONS: readonly { id: FormatId; label: string }[] = SIZE_MENU

/** The words in an empty box once the examples stop (a click or typing stops them). */
export const PLACEHOLDER = "Describe your post and I'll set it up…"
/** The status chip while the answer is on its way (Figma 400:13355: one chip, its words change). */
export const WAITING_STEP = 'Reading your words…'
/** The status chip's words change this often once the answer is here (all at once with reduced motion). */
export const STEP_MS = 500
/** How often the rotating example is redrawn. */
export const EXAMPLE_TICK_MS = 40

export function sizeLabel(choice: SizeChoice): string {
  if (choice.kind === 'custom') return `${choice.size.width} × ${choice.size.height}`
  return SIZE_OPTIONS.find((o) => o.id === choice.id)?.label ?? ''
}

/** The status chip's words once the plan is here: the path, the feel, then the first text (or putting it together). */
export function statusSteps(plan: Plan): string[] {
  const first = plan.objects.find((o) => o.kind === 'text' && o.text)?.text
  return ['Drawing the path…', 'Picking the feel…', first ? `Writing “${first}”…` : 'Putting it together…']
}

type Phase = { kind: 'idle' } | { kind: 'asking' } | { kind: 'showing'; steps: string[]; shown: number }

/** The rotating example, while it runs: its frame, redrawn every tick. */
export function useRotatingExample(running: boolean, examples: readonly string[] = EXAMPLE_PROMPTS) {
  const [ms, setMs] = useState(0)
  useEffect(() => {
    if (!running) return
    // with reduced motion the first example stays, whole and still
    if (prefersReducedMotion()) return
    const start = Date.now()
    const id = setInterval(() => setMs(Date.now() - start), EXAMPLE_TICK_MS)
    return () => clearInterval(id)
  }, [running])
  if (prefersReducedMotion()) return { index: 0, text: examples[0] ?? '', opacity: 1 }
  return exampleAt(ms, examples)
}

/**
 * "Describe it" (Spec 5; Figma "Apple look" 400:12493 idle, 400:12908 typed, 414:12113 long prompt, 400:13323 setting up):
 * the dark glass prompt box in the banner with the photo and size chips and the round send button, and the ghost peeking
 * over its top-left edge. While it is empty, the placeholder types in an example, holds it, fades and types the next one;
 * a click or typing stops it, and Tab or → fills in the one showing. A long prompt scrolls inside the box, which never
 * grows. Sending shows the size chip and one status chip whose words change, with the glow along the bottom; Stop
 * cancels. The photo stays in the browser: only "has a photo" is sent.
 */
export function DescribeBox({
  size,
  onSize,
  onCustom,
  onBusy,
  onReady,
  request = requestSetup,
}: {
  size: SizeChoice
  onSize: (choice: SizeChoice) => void
  /** "Custom size…" in the size menu: opens the Custom size window. */
  onCustom: () => void
  /** True while it sets up, so the templates can fade. */
  onBusy: (busy: boolean) => void
  /** The steps are done: build the scene and open it. A rejection shows the kind error line. */
  onReady: (plan: Plan, photo: File | null, standIn?: boolean) => Promise<void>
  request?: (ask: SetupAsk, opts?: SetupOptions) => Promise<SetupResult>
}) {
  const [prompt, setPrompt] = useState('')
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null)
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [error, setError] = useState<string | null>(null)
  const [canTryAgain, setCanTryAgain] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  // development only: the answer came from the stand-in designer, not an AI
  const [standIn, setStandIn] = useState(false)
  // the examples run until the first click or key in the box
  const [examples, setExamples] = useState(true)
  const ask = useRef<AbortController | null>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const field = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const sizeButton = useRef<HTMLButtonElement>(null)
  const busy = phase.kind !== 'idle'
  const ready = cleanPrompt(prompt) !== null
  const rotating = examples && prompt === '' && !busy
  const example = useRotatingExample(rotating)

  const clearTimers = () => {
    for (const t of timers.current) clearTimeout(t)
    timers.current = []
  }
  const later = (ms: number, run: () => void) => timers.current.push(setTimeout(run, ms))

  useEffect(
    () => () => {
      ask.current?.abort()
      clearTimers()
    },
    [],
  )
  useEffect(() => () => (photo ? URL.revokeObjectURL(photo.url) : undefined), [photo])

  const backToIdle = (line: string | null, retry = false) => {
    ask.current = null
    clearTimers()
    setPhase({ kind: 'idle' })
    setError(line)
    setCanTryAgain(retry)
    onBusy(false)
  }

  const finish = (plan: Plan, fromStandIn = false) => {
    onReady(plan, photo?.file ?? null, fromStandIn).catch(() => backToIdle(LINES.failed))
  }

  const reveal = (plan: Plan, fromStandIn: boolean) => {
    const steps = statusSteps(plan)
    setStandIn(fromStandIn)
    if (prefersReducedMotion()) {
      setPhase({ kind: 'showing', steps, shown: steps.length })
      later(STEP_MS, () => finish(plan, fromStandIn))
      return
    }
    setPhase({ kind: 'showing', steps, shown: 1 })
    for (let i = 2; i <= steps.length; i++) later(STEP_MS * (i - 1), () => setPhase({ kind: 'showing', steps, shown: i }))
    later(STEP_MS * steps.length, () => finish(plan, fromStandIn))
  }

  const send = async () => {
    const text = cleanPrompt(prompt)
    if (text === null || busy) return
    setMenuOpen(false)
    setError(null)
    setPhase({ kind: 'asking' })
    onBusy(true)
    const ctrl = new AbortController()
    ask.current = ctrl
    const startedAt = Date.now()
    // the product photo as a small JPEG, so the AI can design around the real product
    const jpeg = photo ? await fileToJpeg(photo.file) : undefined
    const result = await request({ prompt: text, size: size.kind === 'custom' ? 'custom' : size.id, hasPhoto: photo !== null, ...(jpeg ? { photo: jpeg } : {}) }, { signal: ctrl.signal })
    if (ask.current !== ctrl) return // stopped meanwhile
    if (result.kind === 'plan') {
      // the result shows no earlier than 10 s after Send, including the steps that follow (Stop works the whole time)
      await waitForFloor(startedAt, ctrl.signal, (prefersReducedMotion() ? 1 : statusSteps(result.plan).length) * STEP_MS)
      if (ask.current !== ctrl) return
      reveal(result.plan, result.standIn === true)
    } else backToIdle(result.kind === 'error' ? result.line : null, result.kind === 'error' && result.retry === true)
  }

  const stop = () => {
    ask.current?.abort()
    backToIdle(null)
    field.current?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Tab or → takes the example that is showing, while the box is still empty
    if (rotating && (e.key === 'Tab' || e.key === 'ArrowRight') && !e.shiftKey) {
      e.preventDefault()
      setPrompt(EXAMPLE_PROMPTS[example.index] ?? '')
      setExamples(false)
      return
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void send()
      return
    }
    if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete') setExamples(false)
  }

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !file.type.startsWith('image/')) return
    setPhoto({ file, url: URL.createObjectURL(file) })
  }

  const pickSize = (choice: SizeChoice) => {
    onSize(choice)
    setMenuOpen(false)
  }

  // a long prompt keeps its end and the caret in view (Figma 02b: the last lines show, the thumb at the bottom)
  useLayoutEffect(() => {
    const f = field.current
    if (f && f.selectionStart === f.value.length) f.scrollTop = f.scrollHeight
  }, [prompt])

  const slow = useSlow(phase.kind === 'asking')
  const status = phase.kind === 'showing' ? (phase.steps[phase.shown - 1] ?? '') : slow ? SLOW_LINE : WAITING_STEP

  return (
    <div className="dm-describe">
      <img className="dm-describe__ghost" src={ghost} alt="" aria-hidden="true" width={73} height={66} />
      {/* the glow runs while the AI works and stops when the result arrives (or on Stop) */}
      <PromptGlow active={phase.kind === 'asking'} className={busy ? 'dm-describe__box dm-describe__box--busy' : 'dm-describe__box'}>
        <div className="dm-describe__content">
          <textarea
            ref={field}
            className="dm-describe__field"
            aria-label="Describe your post"
            placeholder={rotating ? '' : PLACEHOLDER}
            maxLength={PROMPT_MAX}
            rows={2}
            value={prompt}
            readOnly={busy}
            onPointerDown={() => setExamples(false)}
            onChange={(e) => {
              setPrompt(e.target.value)
              setExamples(false)
              setError(null)
            }}
            onKeyDown={onKeyDown}
          />
          {rotating ? (
            <span className="dm-describe__example" aria-hidden="true" style={{ opacity: example.opacity }}>
              {example.text}
            </span>
          ) : null}
          {busy ? (
            <div className="dm-describe__options" aria-label="What I picked">
              <span className="dm-pill dm-describe__chip">
                <img className="dm-pill__icon" src={doneIcon} alt="" width={16} height={16} />
                <span className="dm-pill__label">{sizeLabel(size)}</span>
              </span>
              <span className="dm-pill dm-describe__chip dm-describe__chip--status">
                <span className="dm-pill__icon dm-describe__loader">
                  <DiamondLoader size={16} />
                </span>
                <span className="dm-pill__label dm-shimmer" role="status">
                  {status}
                </span>
              </span>
              {standIn && import.meta.env.DEV ? <StandInLabel /> : null}
            </div>
          ) : (
            <div className="dm-describe__options">
              {photo ? (
                <span className="dm-pill dm-describe__chip dm-describe__chip--photo">
                  <img className="dm-pill__icon dm-describe__thumb" src={photo.url} alt="" width={20} height={20} />
                  <span className="dm-describe__filename">{photo.file.name}</span>
                  <button type="button" className="dm-pill__icon dm-describe__remove" aria-label={`Remove ${photo.file.name}`} onClick={() => setPhoto(null)}>
                    <img src={removeIcon} alt="" width={12} height={12} />
                  </button>
                </span>
              ) : (
                <button type="button" className="dm-pill dm-describe__chip" onClick={() => fileInput.current?.click()}>
                  <img className="dm-pill__icon" src={photoIcon} alt="" width={16} height={16} />
                  <span className="dm-pill__label">Add your product photo</span>
                </button>
              )}
              <input ref={fileInput} className="dm-visually-hidden" type="file" accept="image/*" tabIndex={-1} aria-label="Choose your product photo" onChange={onFile} />
              <button
                ref={sizeButton}
                type="button"
                className="dm-pill dm-describe__chip dm-describe__chip--size"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label={`Size: ${sizeLabel(size)}`}
                onClick={() => setMenuOpen((o) => !o)}
              >
                <img className="dm-pill__icon" src={sizeIcon} alt="" width={16} height={16} />
                <span>{sizeLabel(size)}</span>
                <img className="dm-pill__icon dm-pill__icon--small" src={chevronIcon} alt="" width={12} height={12} />
              </button>
              {menuOpen ? (
                <SizeMenu
                  anchor={sizeButton}
                  current={size.kind === 'custom' ? 'custom' : size.id}
                  onPick={(id) => pickSize({ kind: 'format', id })}
                  onCustom={() => {
                    setMenuOpen(false)
                    onCustom()
                  }}
                  onClose={() => setMenuOpen(false)}
                />
              ) : null}
            </div>
          )}
          {busy ? (
            <button type="button" className="dm-describe__send dm-describe__send--stop" aria-label="Stop" onClick={stop}>
              <span className="dm-describe__stopmark" />
            </button>
          ) : (
            <button type="button" className="dm-describe__send" aria-label="Set it up" disabled={!ready} onClick={() => void send()}>
              <img src={arrowIcon} alt="" width={18} height={18} />
            </button>
          )}
        </div>
      </PromptGlow>
      {error && !busy ? (
        <ErrorLine line={error} retry={canTryAgain} onRetry={() => void send()} />
      ) : null}
    </div>
  )
}
