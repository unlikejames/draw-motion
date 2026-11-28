import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, KeyboardEvent } from 'react'
import { PROMPT_COUNTER_FROM, PROMPT_MAX, cleanPrompt } from '../../ai/recipe'
import type { Recipe } from '../../ai/recipe'
import { LINES, requestSetup } from '../../ai/setupClient'
import type { SetupAsk, SetupOptions, SetupResult } from '../../ai/setupClient'
import { prefersReducedMotion } from '../../editor/ScenePreview'
import type { FormatId } from '../../render/scene'
import { DiamondLoader } from '../../ui/DiamondLoader'
import type { Size } from './customSize'
import { EXAMPLE_PROMPTS, exampleAt } from './examplePrompts'
import { PromptGlow } from './PromptGlow'
import arrowIcon from './assets/describe/arrow.svg'
import chevronIcon from './assets/describe/chevron-light.svg'
import doneIcon from './assets/describe/done16.svg'
import ghost from './assets/describe/ghost.svg'
import photoIcon from './assets/describe/photo-light.svg'
import removeIcon from './assets/describe/remove-light.svg'
import sizeIcon from './assets/describe/size-light.svg'

/** The size the chip has picked: one of the formats, or the visitor's own size. It also sizes the template tiles. */
export type SizeChoice = { kind: 'format'; id: FormatId } | { kind: 'custom'; size: Size }

/** The sizes in the size menu, each with its hint under it (the size cards' lines, Figma 400:12447; kept, James 28 Nov). */
export const SIZE_OPTIONS: readonly { id: FormatId; label: string; hint: string }[] = [
  { id: 'reel', label: 'Reel 9:16', hint: 'TikTok, Reels, Status' },
  { id: 'post', label: 'Post 4:5', hint: 'IG & Facebook feed' },
  { id: 'wide', label: 'Wide 16:9', hint: 'YouTube & websites' },
]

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

/** The status chip's words once the recipe is here: the path, the feel, then the first text (or putting it together). */
export function statusSteps(recipe: Recipe): string[] {
  const first = recipe.texts[0]
  return ['Drawing the path…', 'Picking the feel…', first ? `Writing “${first}”…` : 'Putting it together…']
}

type Phase = { kind: 'idle' } | { kind: 'asking' } | { kind: 'showing'; steps: string[]; shown: number }

/** The rotating example, while it runs: its frame, redrawn every tick. */
function useRotatingExample(running: boolean) {
  const [ms, setMs] = useState(0)
  useEffect(() => {
    if (!running) return
    // with reduced motion the first example stays, whole and still
    if (prefersReducedMotion()) return
    const start = Date.now()
    const id = setInterval(() => setMs(Date.now() - start), EXAMPLE_TICK_MS)
    return () => clearInterval(id)
  }, [running])
  if (prefersReducedMotion()) return { index: 0, text: EXAMPLE_PROMPTS[0], opacity: 1 }
  return exampleAt(ms)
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
  onReady: (recipe: Recipe, photo: File | null) => Promise<void>
  request?: (ask: SetupAsk, opts?: SetupOptions) => Promise<SetupResult>
}) {
  const [prompt, setPrompt] = useState('')
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null)
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [error, setError] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  // the examples run until the first click or key in the box
  const [examples, setExamples] = useState(true)
  const ask = useRef<AbortController | null>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const field = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const sizeButton = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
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

  // the size menu closes on Escape or a press outside it
  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !sizeButton.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [menuOpen])

  const backToIdle = (line: string | null) => {
    ask.current = null
    clearTimers()
    setPhase({ kind: 'idle' })
    setError(line)
    onBusy(false)
  }

  const finish = (recipe: Recipe) => {
    onReady(recipe, photo?.file ?? null).catch(() => backToIdle(LINES.failed))
  }

  const reveal = (recipe: Recipe) => {
    const steps = statusSteps(recipe)
    if (prefersReducedMotion()) {
      setPhase({ kind: 'showing', steps, shown: steps.length })
      later(STEP_MS, () => finish(recipe))
      return
    }
    setPhase({ kind: 'showing', steps, shown: 1 })
    for (let i = 2; i <= steps.length; i++) later(STEP_MS * (i - 1), () => setPhase({ kind: 'showing', steps, shown: i }))
    later(STEP_MS * steps.length, () => finish(recipe))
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
    const result = await request({ prompt: text, size: size.kind === 'custom' ? 'custom' : size.id, hasPhoto: photo !== null }, { signal: ctrl.signal })
    if (ask.current !== ctrl) return // stopped meanwhile
    if (result.kind === 'recipe') reveal(result.recipe)
    else backToIdle(result.kind === 'error' ? result.line : null)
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
    sizeButton.current?.focus()
  }

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]') ?? [])]
    const at = items.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') {
      e.preventDefault()
      setMenuOpen(false)
      sizeButton.current?.focus()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      items[(at + step + items.length) % items.length]?.focus()
    }
  }
  useEffect(() => {
    if (menuOpen) menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"], [role^="menuitem"]')?.focus()
  }, [menuOpen])

  const count = prompt.length
  const status = phase.kind === 'showing' ? (phase.steps[phase.shown - 1] ?? '') : WAITING_STEP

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
              <span className="dm-describe__chip">
                <img src={doneIcon} alt="" width={16} height={16} />
                {sizeLabel(size)}
              </span>
              <span className="dm-describe__chip dm-describe__chip--status">
                <DiamondLoader size={16} />
                <span className="dm-shimmer" role="status">
                  {status}
                </span>
              </span>
            </div>
          ) : (
            <div className="dm-describe__options">
              {photo ? (
                <span className="dm-describe__chip dm-describe__chip--photo">
                  <img className="dm-describe__thumb" src={photo.url} alt="" width={20} height={20} />
                  <span className="dm-describe__filename">{photo.file.name}</span>
                  <button type="button" className="dm-describe__remove" aria-label={`Remove ${photo.file.name}`} onClick={() => setPhoto(null)}>
                    <img src={removeIcon} alt="" width={12} height={12} />
                  </button>
                </span>
              ) : (
                <button type="button" className="dm-describe__chip" onClick={() => fileInput.current?.click()}>
                  <img src={photoIcon} alt="" width={16} height={16} />
                  Add your product photo
                </button>
              )}
              <input ref={fileInput} className="dm-visually-hidden" type="file" accept="image/*" tabIndex={-1} aria-label="Choose your product photo" onChange={onFile} />
              <span className="dm-describe__sizewrap">
                <button
                  ref={sizeButton}
                  type="button"
                  className="dm-describe__chip"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label={`Size: ${sizeLabel(size)}`}
                  onClick={() => setMenuOpen((o) => !o)}
                >
                  <img src={sizeIcon} alt="" width={16} height={16} />
                  {sizeLabel(size)}
                  <img src={chevronIcon} alt="" width={12} height={12} />
                </button>
                {menuOpen ? (
                  <div ref={menu} className="dm-describe__menu" role="menu" aria-label="Size" onKeyDown={onMenuKey}>
                    {SIZE_OPTIONS.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={size.kind === 'format' && size.id === o.id}
                        aria-label={o.label}
                        aria-describedby={`dm-size-hint-${o.id}`}
                        className="dm-describe__menuitem dm-describe__menuitem--hint"
                        onClick={() => pickSize({ kind: 'format', id: o.id })}
                      >
                        <span>{o.label}</span>
                        <span id={`dm-size-hint-${o.id}`} className="dm-describe__menuhint">
                          {o.hint}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={size.kind === 'custom'}
                      className="dm-describe__menuitem"
                      onClick={() => {
                        setMenuOpen(false)
                        onCustom()
                      }}
                    >
                      Custom…
                    </button>
                  </div>
                ) : null}
              </span>
            </div>
          )}
          {count >= PROMPT_COUNTER_FROM && !busy ? (
            <span className="dm-describe__count" aria-live="polite">
              {count}/{PROMPT_MAX}
            </span>
          ) : null}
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
        <p className="dm-describe__line" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
