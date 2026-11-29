import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { DistortionWave } from 'distortion-waves'
import type { DistortionWaveHandle } from 'distortion-waves'
import { buildFromPlan } from '../../ai/buildFromPlan'
import type { PlanPhoto } from '../../ai/buildFromPlan'
import { cleanPrompt } from '../../ai/limits'
import { repairPlan } from '../../ai/plan'
import type { Plan } from '../../ai/plan'
import { contextFor } from '../../ai/sceneContext'
import { LINES, requestSetup } from '../../ai/setupClient'
import { logRepair } from '../../ai/devLog'
import { SLOW_LINE, useSlow, waitForFloor } from '../../ai/useSlow'
import { drawableToJpeg } from '../../ai/photoJpeg'
import { StandInLabel } from '../../app/start/StandInLabel'
import { ErrorLine } from '../../app/start/ErrorLine'
import type { SetupAsk, SetupOptions, SetupResult } from '../../ai/setupClient'
import { nextNumber, openStage, shownVersion, stageReducer } from '../../ai/versions'
import type { Version } from '../../ai/versions'
import { PromptGlow } from '../../app/start/PromptGlow'
import { useRotatingExample } from '../../app/start/DescribeBox'
import arrowIcon from '../../app/start/assets/describe/arrow.svg'
import type { ImageStore } from '../../render/imageStore'
import { FORMAT_SIZES } from '../../render/scene'
import type { FormatId, Scene } from '../../render/scene'
import { DiamondLoader } from '../../ui/DiamondLoader'
import { prefersReducedMotion } from '../ScenePreview'
import closeIcon from '../assets/figma/stage-close.svg'
import { WAVE_PALETTE, devWaveScrub } from '../canvas/SceneWave'
import { StageChips } from './StageChips'
import { StagePlayer, stageBox } from './StagePlayer'
import { VersionsRail } from './VersionsRail'

/** The words that rotate in the empty prompt bar (James, 29 Nov): changes the seller may want. */
export const CHANGE_EXAMPLES = ['Make it a bit slower', 'Put the price bigger', 'Use my brand colours'] as const

/** The design is 1440 x 1024 (Figma 06 and 07); a smaller window shrinks it, a bigger one never grows it. */
export function stageScale(width: number, height: number): number {
  return Math.max(0.4, Math.min(1, width / 1440, height / 1024))
}

function useWindowScale(): number {
  const [k, setK] = useState(() => (typeof window === 'undefined' ? 1 : stageScale(window.innerWidth, window.innerHeight)))
  useEffect(() => {
    const on = () => setK(stageScale(window.innerWidth, window.innerHeight))
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return k
}

/** The seller's first photo in a scene, as the plan's photo (new versions put it in the plan's photo slot). */
export function photoOf(scene: Scene): PlanPhoto | undefined {
  const image = scene.objects.find((o) => o.kind === 'image')
  return image && image.kind === 'image' ? { imageId: image.imageId, width: image.width, height: image.height, fileName: image.name ?? 'photo' } : undefined
}

/** "Reel 9:16", "Post 4:5", "Wide 16:9", or "1200 × 800" for the size chip. */
export function sizeWords(scene: { width: number; height: number }): string {
  const hit = (Object.entries(FORMAT_SIZES) as [keyof typeof FORMAT_SIZES, { width: number; height: number }][]).find(([, s]) => s.width === scene.width && s.height === scene.height)
  if (!hit) return `${scene.width} × ${scene.height}`
  return hit[0] === 'reel' ? 'Reel 9:16' : hit[0] === 'post' ? 'Post 4:5' : 'Wide 16:9'
}

/** Which format a size is, if it is one. */
export function formatOf(size: { width: number; height: number }): FormatId | undefined {
  return (Object.keys(FORMAT_SIZES) as FormatId[]).find((id) => FORMAT_SIZES[id].width === size.width && FORMAT_SIZES[id].height === size.height)
}

/** The wave's start: a strip at the bottom of the result, like a button there (type "vertical" runs up the view). */
const waveSource = (box: { width: number; height: number }) => ({ x: box.width / 2 - 24, y: box.height - 28, w: 48, h: 20 })

/** What a changed result shows: the old version, then the new one revealed by a wave (instantly with reduced motion). */
function ResultView({ version, revealN, images, onRevealed }: { version: Version; revealN: number | null; images: ImageStore; onRevealed: () => void }) {
  const [shown, setShown] = useState(version)
  const [incoming, setIncoming] = useState<Version | null>(null)
  const wave = useRef<DistortionWaveHandle>(null)
  const box = stageBox(shown.scene)
  const nextBox = stageBox(version.scene)

  useEffect(() => {
    if (version.n === shown.n || incoming?.n === version.n) return
    const canWave = revealN === version.n && !prefersReducedMotion() && typeof ResizeObserver !== 'undefined'
    if (canWave) setIncoming(version)
    else {
      setShown(version)
      if (revealN === version.n) onRevealed()
    }
  }, [version, shown.n, incoming?.n, revealN, onRevealed])

  useEffect(() => {
    if (!incoming) return
    let alive = true
    void (async () => {
      await wave.current?.prepare().catch(() => undefined)
      if (alive) wave.current?.play({ source: waveSource(box) })
    })()
    return () => {
      alive = false
    }
    // the wave starts once per arriving version
  }, [incoming?.n])

  const finish = useCallback(() => {
    setIncoming((now) => {
      if (now) setShown(now)
      return null
    })
    onRevealed()
  }, [onRevealed])

  if (incoming) {
    return (
      <DistortionWave
        key={incoming.n}
        ref={wave}
        className="dm-rstage__wave"
        data-testid="stage-wave"
        type="vertical"
        palette={WAVE_PALETTE}
        reducedMotion="system"
        scrub={devWaveScrub(undefined, 'stagewave')}
        revealedContent={<StagePlayer scene={incoming.scene} images={images} width={nextBox.width} height={nextBox.height} />}
        onFinish={finish}
        style={{ width: Math.max(box.width, nextBox.width), height: Math.max(box.height, nextBox.height) }}
      >
        <StagePlayer scene={shown.scene} images={images} width={box.width} height={box.height} />
      </DistortionWave>
    )
  }
  return <StagePlayer key={shown.n} scene={shown.scene} images={images} width={box.width} height={box.height} />
}

export interface ResultStageProps {
  /** Version 1: the scene as it is now (the one the AI just made, or the one in the editor). */
  scene: Scene
  /** The plan version 1 was built from, when it has one (then a change is sent as that plan). */
  plan?: Plan
  /** Version 1 came from the stand-in designer (development only: a label says so). */
  standIn?: boolean
  images: ImageStore
  /** "Use this": the version that shows becomes the scene. */
  onUse: (scene: Scene) => void
  /** The x (or Escape): leave everything as it was. */
  onClose: () => void
  request?: (ask: SetupAsk, opts?: SetupOptions) => Promise<SetupResult>
}

/**
 * The result stage (Figma "Apple look" 06 AI result 400:14316, 07 Making version 2 400:16214): a full screen, dimmed stage
 * with the scene playing big in the middle on a loop, the versions rail beside it, "Use this" and the x at the top, and
 * the prompt bar at the bottom for changes ("Make it slower"). While a new version is made the result is blurred, a pill
 * says "Drawing version 2 · Cancel" with the diamond loader, the rail shows a loading tile, the glow runs along the bar
 * and its button is Stop. The new version arrives with a distortion wave (type "vertical"). Used by the start screen
 * (after "Describe it") and by "Edit with AI" in the editor.
 */
export function ResultStage({ scene, plan, standIn: openedStandIn = false, images, onUse, onClose, request = requestSetup }: ResultStageProps) {
  const [stage, dispatch] = useReducer(stageReducer, undefined, () => openStage(scene, plan))
  const [prompt, setPrompt] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [canTryAgain, setCanTryAgain] = useState(false)
  const [standIn, setStandIn] = useState(openedStandIn)
  const [revealN, setRevealN] = useState<number | null>(null)
  const [examples, setExamples] = useState(true)
  const ask = useRef<AbortController | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const k = useWindowScale()
  const version = shownVersion(stage)
  const making = stage.making
  const slow = useSlow(making !== null)
  const scenePhoto = useMemo(() => photoOf(scene), [scene])
  // the chips decide the next version: the x on the photo leaves it out, the size menu picks its shape
  const [keepPhoto, setKeepPhoto] = useState(true)
  const [nextSize, setNextSize] = useState<{ width: number; height: number } | null>(null)
  const sendPhoto = keepPhoto ? scenePhoto : undefined
  const frame = nextSize ?? { width: version.scene.width, height: version.scene.height }
  const rotating = examples && prompt === '' && !making
  const example = useRotatingExample(rotating, CHANGE_EXAMPLES)
  const ready = cleanPrompt(prompt) !== null

  useEffect(() => {
    root.current?.focus()
    return () => ask.current?.abort()
  }, [])

  const cancel = () => {
    ask.current?.abort()
    ask.current = null
    dispatch({ kind: 'cancel' })
  }

  const close = () => {
    cancel()
    onClose()
  }

  const send = async () => {
    const text = cleanPrompt(prompt)
    if (text === null || making) return
    setError(null)
    setCanTryAgain(false)
    const madeN = nextNumber(stage)
    dispatch({ kind: 'ask', asked: text })
    const ctrl = new AbortController()
    ask.current = ctrl
    const photo = sendPhoto
    const startedAt = Date.now()
    // the photo as a small JPEG (its own picture from the images in this stage), so the AI designs around the real product
    const entry = photo ? images.get(photo.imageId) : undefined
    const jpeg = entry ? await drawableToJpeg(entry.source as Parameters<typeof drawableToJpeg>[0]) : undefined
    const result = await request({ prompt: text, size: 'custom', hasPhoto: photo !== undefined, context: contextFor(version), ...(jpeg ? { photo: jpeg } : {}) }, { signal: ctrl.signal })
    if (ask.current !== ctrl) return // cancelled meanwhile
    // the new version shows no earlier than 10 s after Send; Cancel works the whole time
    if (result.kind === 'plan') {
      await waitForFloor(startedAt, ctrl.signal)
      if (ask.current !== ctrl) return
    }
    ask.current = null
    if (result.kind === 'plan') {
      // repaired against this frame, never replaced by a template; nothing left to draw is an error, not a fallback scene
      const { plan: safe, fixes } = repairPlan(result.plan, { ...frame, hasPhoto: photo !== undefined })
      logRepair('result stage', result.plan, safe, fixes)
      setStandIn(result.standIn === true)
      if (safe.objects.length > 0) {
        const built = buildFromPlan(safe, { size: frame, photo })
        setRevealN(madeN)
        dispatch({ kind: 'arrive', scene: built, plan: safe })
        setPrompt('')
        setExamples(true)
        return
      }
      setError(LINES.retry)
      setCanTryAgain(true)
    } else if (result.kind === 'error') {
      setError(result.line)
      setCanTryAgain(result.retry === true)
    }
    dispatch({ kind: 'cancel' })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    }
  }

  const onFieldKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (rotating && (e.key === 'Tab' || e.key === 'ArrowRight') && !e.shiftKey) {
      e.preventDefault()
      setPrompt(example.text.length < (CHANGE_EXAMPLES[example.index]?.length ?? 0) ? (CHANGE_EXAMPLES[example.index] ?? '') : example.text)
      setExamples(false)
      return
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void send()
    }
  }

  const box = stageBox(version.scene)
  const root0 = typeof document === 'undefined' ? null : document.body
  if (!root0) return null
  const shownN = version.n

  return createPortal(
    <div ref={root} className="dm-rstage" role="dialog" aria-modal="true" aria-labelledby="dm-stage-title" tabIndex={-1} onKeyDown={onKeyDown} style={{ ['--dm-stage-k' as string]: String(k) }}>
      <div className="dm-rstage__scrim" onPointerDown={() => undefined} />
      {/* in the window's top right corner (not the 1440 design's), shrunk with it: a short window keeps them in the corner */}
      <div className="dm-rstage__actions">
        <button type="button" className="dm-pill dm-rstage__use" disabled={making !== null} onClick={() => onUse(version.scene)}>
          <span className="dm-pill__label">Use this</span>
        </button>
        <button type="button" className="dm-rstage__close" aria-label="Close" onClick={close}>
          <img src={closeIcon} alt="" width={14} height={14} />
        </button>
      </div>
      <div className="dm-rstage__col">
        {/* Figma 06 / 07 keep the "Heading" frame (400:15799) empty: the words are for screen readers only */}
        <div className="dm-rstage__heading dm-visually-hidden">
          <h2 id="dm-stage-title" className="dm-rstage__title">
            {making ? `Making version ${making.n}…` : "Here's your post"}
          </h2>
          <p className="dm-rstage__sub">{making ? `Version ${shownN} stays, so you can always go back` : `Version ${shownN} · press play to watch it move`}</p>
          {standIn && import.meta.env.DEV ? <StandInLabel /> : null}
        </div>


        <div className="dm-rstage__box" style={{ width: box.width, height: box.height }}>
          <div className="dm-rstage__rail">
            <VersionsRail stage={stage} images={images} onShow={(n) => dispatch({ kind: 'show', n })} />
          </div>
          <div className="dm-rstage__result" style={{ width: box.width, height: box.height }} aria-busy={making !== null || undefined}>
            <ResultView version={version} revealN={revealN} images={images} onRevealed={() => setRevealN(null)} />
            {making ? (
              <>
                <div className="dm-rstage__veil" />
                <div className="dm-rstage__pill" role="status">
                  <DiamondLoader size={26} />
                  <span className="dm-rstage__pilltext">{slow ? SLOW_LINE : `Drawing version ${making.n}`}</span>
                  <span className="dm-rstage__pillline" aria-hidden="true" />
                  <button type="button" className="dm-rstage__cancel" onClick={cancel}>
                    Cancel
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>

        <div className="dm-stagebar">
          <PromptGlow active={making !== null} className={making ? 'dm-describe__box dm-describe__box--busy' : 'dm-describe__box'}>
            <div className="dm-describe__content">
              <textarea
                ref={field}
                className="dm-describe__field"
                aria-label="Ask for a change"
                placeholder={rotating ? '' : 'Say what to change…'}
                maxLength={600}
                rows={2}
                value={prompt}
                readOnly={making !== null}
                onPointerDown={() => setExamples(false)}
                onChange={(e) => {
                  setPrompt(e.target.value)
                  setExamples(false)
                  setError(null)
                }}
                onKeyDown={onFieldKey}
              />
              {rotating ? (
                <span className="dm-describe__example" aria-hidden="true" style={{ opacity: example.opacity }}>
                  {example.text}
                </span>
              ) : null}
              <StageChips
                photo={sendPhoto}
                images={images}
                onRemovePhoto={() => setKeepPhoto(false)}
                sizeLabel={sizeWords(frame)}
                format={formatOf(frame)}
                onPickSize={(id) => setNextSize(FORMAT_SIZES[id])}
              />
              {making ? (
                <button type="button" className="dm-describe__send dm-describe__send--stop" aria-label="Stop" onClick={cancel}>
                  <span className="dm-describe__stopmark" />
                </button>
              ) : (
                <button type="button" className="dm-describe__send" aria-label="Make a new version" disabled={!ready} onClick={() => void send()}>
                  <img src={arrowIcon} alt="" width={18} height={18} />
                </button>
              )}
            </div>
          </PromptGlow>
          {error && !making ? (
            <ErrorLine line={error} retry={canTryAgain} onRetry={() => void send()} />
          ) : null}
        </div>
      </div>
    </div>,
    root0,
  )
}
