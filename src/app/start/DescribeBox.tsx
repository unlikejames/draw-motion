import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, KeyboardEvent } from 'react'
import { PROMPT_COUNTER_FROM, PROMPT_MAX, cleanPrompt, recipeSteps } from '../../ai/recipe'
import type { Recipe } from '../../ai/recipe'
import { LINES, requestSetup } from '../../ai/setupClient'
import type { SetupAsk, SetupOptions, SetupResult } from '../../ai/setupClient'
import { prefersReducedMotion } from '../../editor/ScenePreview'
import type { FormatId } from '../../render/scene'
import type { Size } from './customSize'
import arrowIcon from './assets/describe/arrow.svg'
import chevronIcon from './assets/describe/chevron.svg'
import doneIcon from './assets/describe/done.svg'
import ghost from './assets/describe/ghost.svg'
import photoIcon from './assets/describe/photo.svg'
import removeIcon from './assets/describe/remove.svg'
import sizeIcon from './assets/describe/size.svg'
import workingIcon from './assets/describe/working.svg'

/** The size the chip has picked: one of the formats, or the visitor's own size. It also sizes the template tiles. */
export type SizeChoice = { kind: 'format'; id: FormatId } | { kind: 'custom'; size: Size }

export const SIZE_OPTIONS: readonly { id: FormatId; label: string }[] = [
  { id: 'reel', label: 'Reel 9:16' },
  { id: 'post', label: 'Post 4:5' },
  { id: 'wide', label: 'Wide 16:9' },
]

/** The "Try:" chips (Figma 360:7914). */
export const SUGGESTIONS = ['New sneakers, 20% off, make it bouncy', 'Jollof rice, ₦3,500 a plate', 'Grand opening this Saturday'] as const

export const PLACEHOLDER = "Describe your post and I'll set it up…"
export const STATUS_LINE = 'Setting up your post. You can change everything after.'
/** Always shown under the box (James, 28 Nov): what is sent where. */
export const PRIVACY_LINE = "What you type is sent to Google's Gemini AI to set up your post. Your photo stays on your device."
/** The step shown while the answer is on its way (not in Figma: it has only the steps of a recipe). */
export const WAITING_STEP = 'Reading your words…'
/** The steps appear this far apart (all at once with reduced motion). */
export const STEP_MS = 350

export function sizeLabel(choice: SizeChoice): string {
  if (choice.kind === 'custom') return `${choice.size.width} × ${choice.size.height}`
  return SIZE_OPTIONS.find((o) => o.id === choice.id)?.label ?? ''
}

/** The steps for a recipe, with the chip's size first (the chip decides the size). */
export function stepsFor(recipe: Recipe, size: SizeChoice): string[] {
  const steps = recipeSteps(recipe)
  steps[0] = size.kind === 'custom' ? `Custom ${sizeLabel(size)}` : sizeLabel(size)
  return steps
}

type Phase = { kind: 'idle' } | { kind: 'asking' } | { kind: 'showing'; steps: string[]; shown: number }

/**
 * "Describe it" (Spec 5; Figma 360:7868 idle, 362:7771 typed, 362:8190 setting up): the white prompt box in the banner with
 * the photo and size chips and the round send button, the "Try:" chips under it, and the ghost peeking over its top-left
 * edge. Sending shows the choices one by one; Stop cancels. The photo stays in the browser: only "has a photo" is sent.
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
  const ask = useRef<AbortController | null>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const field = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const sizeButton = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const busy = phase.kind !== 'idle'
  const ready = cleanPrompt(prompt) !== null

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
    const steps = stepsFor(recipe, size)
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
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void send()
    }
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

  return (
    <div className="dm-describe">
      <img className="dm-describe__ghost" src={ghost} alt="" aria-hidden="true" width={73} height={66} />
      <div className={busy ? 'dm-describe__box dm-describe__box--busy' : 'dm-describe__box'}>
        <textarea
          ref={field}
          className="dm-describe__field"
          aria-label="Describe your post"
          placeholder={PLACEHOLDER}
          maxLength={PROMPT_MAX}
          rows={2}
          value={prompt}
          readOnly={busy}
          onChange={(e) => {
            setPrompt(e.target.value)
            setError(null)
          }}
          onKeyDown={onKeyDown}
        />
        {busy ? (
          <ul className="dm-describe__steps" aria-label="What I picked">
            {phase.kind === 'asking' ? (
              <li className="dm-describe__chip dm-describe__chip--working">
                <img className="dm-describe__spin" src={workingIcon} alt="" width={14} height={14} />
                {WAITING_STEP}
              </li>
            ) : (
              phase.steps.slice(0, phase.shown).map((step, i) =>
                i === phase.steps.length - 1 ? (
                  <li key={step} className="dm-describe__chip dm-describe__chip--working">
                    <img className="dm-describe__spin" src={workingIcon} alt="" width={14} height={14} />
                    {step}
                  </li>
                ) : (
                  <li key={step} className="dm-describe__chip dm-describe__chip--done">
                    <img src={doneIcon} alt="" width={14} height={14} />
                    {step}
                  </li>
                ),
              )
            )}
          </ul>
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
                      className="dm-describe__menuitem"
                      onClick={() => pickSize({ kind: 'format', id: o.id })}
                    >
                      {o.label}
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
      {busy ? (
        <p className="dm-describe__line" role="status">
          {STATUS_LINE}
        </p>
      ) : error ? (
        <p className="dm-describe__line" role="alert">
          {error}
        </p>
      ) : (
        <div className="dm-describe__try">
          <span className="dm-describe__trylabel">Try:</span>
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              className="dm-describe__suggestion"
              onClick={() => {
                setPrompt(s)
                field.current?.focus()
              }}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      <p className="dm-describe__privacy">{PRIVACY_LINE}</p>
    </div>
  )
}
