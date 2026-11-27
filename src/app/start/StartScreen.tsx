import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { startLayout } from './startLayout'
import { IntroGuide } from '../guide/IntroGuide'
import { browserMemory, devGuideOverride, hasSeen, markSeen } from '../guide/guideMemory'
import type { GuideMemory } from '../guide/guideMemory'
import ground from './assets/graveyard/ground.svg'
import gravesLeft from './assets/graveyard/left.svg'
import gravesRight from './assets/graveyard/right.svg'
import { NightSky } from '../../editor/sky/NightSky'
import { ImageStore } from '../../render/imageStore'
import { FORMAT_SIZES } from '../../render/scene'
import type { FormatId, Scene } from '../../render/scene'
import { TEMPLATES, buildTemplate } from '../../templates/templates'
import type { TemplateId } from '../../templates/templates'
import logo from './assets/logo.svg'
import web from './assets/web-v8.svg?raw'
import { ContinueCard } from './ContinueCard'
import { CustomSizeWindow } from './CustomSizeWindow'
import { loadLastCustom, saveLastCustom } from './customSize'
import type { Size } from './customSize'
import { projectImageIds } from '../../store/projectStorage'
import type { SavedProject } from '../../store/projectStorage'
import { TemplateCard } from './TemplateCard'
import { loadTemplateImages } from '../../editor/templateImages'

export type FormatChoice = FormatId

/** One spider web (the project's own Figma export, v8) as inline markup, its ids prefixed with its side so the two never clash. */
export function webMarkup(side: 'left' | 'right'): string {
  return web.replaceAll('_18_598', `_dm-web-${side}`)
}

/** The size cards (Figma v8 "Size picker" 310:786), in order: name, shape and what it is for. Then "+ Custom size". */
export const SIZE_CARDS: readonly { id: FormatId; name: string; ratio: string; use: string }[] = [
  { id: 'reel', name: 'Reel', ratio: '9:16', use: 'TikTok, Reels, Status' },
  { id: 'post', name: 'Post', ratio: '4:5', use: 'IG & Facebook feed' },
  { id: 'wide', name: 'Wide', ratio: '16:9', use: 'YouTube & websites' },
]

/** The Custom size window opens with the last size used, or this one. */
export const DEFAULT_CUSTOM: Size = { width: 1200, height: 800 }

/** What the start screen hands the app when a template is opened. */
export interface Opened {
  template: TemplateId
  scene: Scene
}

/**
 * The start screen (Figma v8 310:598): the Draw Motion logo, the banner "What are you making today?" with the size cards and
 * "+ Custom size" (it opens the Custom size window, 321:6020; "Use this size" opens a blank scene at that size), "Pick up where
 * you left off" when a project is saved, and "Start with a template" with the five tiles. A tile opens the editor with that
 * template at the picked size (R1). Halloween touches: the night sky with its shooting stars, the two spider webs and the
 * graveyard.
 */
export function StartScreen({
  onOpen,
  images: given,
  saved,
  onContinue,
  now = Date.now,
  initialFormat = 'reel',
  memory,
  guideMemory = browserMemory(),
}: {
  onOpen: (opened: Opened) => void
  images?: ImageStore
  saved?: { project: SavedProject; images: ImageStore } | null
  onContinue?: () => void
  now?: () => number
  initialFormat?: FormatChoice
  /** Where the last custom size is kept (the browser's local storage by default). */
  memory?: Pick<Storage, 'getItem' | 'setItem'> | null
  /** Where "the intro guide was seen" is kept (the browser's local storage by default). */
  guideMemory?: GuideMemory | null
}) {
  const [format, setFormat] = useState<FormatChoice>(initialFormat)
  // the intro guide opens once, the first time (Figma 338:7960)
  const [intro, setIntro] = useState(() => devGuideOverride() ?? !hasSeen('intro', guideMemory))
  const endIntro = () => {
    markSeen('intro', guideMemory)
    setIntro(false)
  }
  const [lastCustom, setLastCustom] = useState<Size | null>(() => loadLastCustom(memory))
  const [customOpen, setCustomOpen] = useState(false)
  const customButton = useRef<HTMLButtonElement>(null)
  const images = useMemo(() => given ?? new ImageStore(), [given])
  const [imageVersion, setImageVersion] = useState(0)
  const [openedAt] = useState(now)

  useEffect(() => {
    let alive = true
    const savedIds = saved ? projectImageIds(saved.project) : []
    const loads = [loadTemplateImages(images)]
    if (saved && savedIds.length) loads.push(loadTemplateImages(saved.images, savedIds))
    void Promise.all(loads).then(() => alive && setImageVersion((v) => v + 1))
    return () => {
      alive = false
    }
  }, [images, saved])

  const open = (id: TemplateId) => onOpen({ template: id, scene: buildTemplate(id, format) })
  const closeCustom = () => {
    setCustomOpen(false)
    customButton.current?.focus()
  }
  // "Use this size": remembered, then straight into the editor with a blank scene at that size
  const useCustom = (size: Size) => {
    saveLastCustom(size, memory)
    setLastCustom(size)
    setCustomOpen(false)
    onOpen({ template: 'blank', scene: buildTemplate('blank', size) })
  }

  // never scrolls: fit everything in the window (startLayout.ts)
  const win = useWindowSize()
  const layout = startLayout(win.width, win.height, Boolean(saved && onContinue))
  const fitStyle = { '--dm-start-gap': String(layout.gap), '--dm-start-k': String(layout.scale), '--dm-start-offset': `${layout.offset}px` } as CSSProperties

  return (
    <main className="dm-start" aria-label="Start" style={fitStyle}>
      {/* a few shooting stars at a time, behind the banner and the cards; none with reduced motion */}
      <NightSky shower />
      {/* the start screen's own graveyard (Figma 333:6305): the ground strip and two small groups at the far edges */}
      <img className="dm-start__ground" src={ground} alt="" aria-hidden="true" />
      <img className="dm-start__graves dm-start__graves--left" src={gravesLeft} alt="" aria-hidden="true" />
      <img className="dm-start__graves dm-start__graves--right" src={gravesRight} alt="" aria-hidden="true" />
      <header className="dm-start__top">
        <img className="dm-start__logo" src={logo} alt="Draw Motion" width={171} height={51} />
      </header>
      <section className="dm-start__band" aria-labelledby="dm-start-title">
        {/* drawn inline so the pumpkin and the star can bounce on their threads; each copy gets its own ids */}
        <span className="dm-start__web dm-start__web--left" aria-hidden="true" dangerouslySetInnerHTML={{ __html: webMarkup('left') }} />
        <span className="dm-start__web dm-start__web--right" aria-hidden="true" dangerouslySetInnerHTML={{ __html: webMarkup('right') }} />
        <h1 id="dm-start-title" className="dm-start__title">
          What are you making today?
        </h1>
        <div className="dm-start__sizes">
          <div className="dm-start__sizegroup" role="radiogroup" aria-label="Format">
            {SIZE_CARDS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={format === f.id}
                aria-label={`${f.name} ${f.ratio}, ${f.use}`}
                className={format === f.id ? 'dm-start__size dm-start__size--on' : 'dm-start__size'}
                onClick={() => setFormat(f.id)}
              >
                <span className="dm-start__sizebox" aria-hidden="true">
                  <span className={`dm-start__shape dm-start__shape--${f.id}`} />
                </span>
                <span className="dm-start__sizetext">
                  <span className="dm-start__sizename">
                    <strong>{f.name}</strong> <span>{f.ratio}</span>
                  </span>
                  <span className="dm-start__sizeuse">{f.use}</span>
                </span>
              </button>
            ))}
          </div>
          <button
            ref={customButton}
            type="button"
            aria-haspopup="dialog"
            aria-label={lastCustom ? `Custom size, last used ${lastCustom.width} × ${lastCustom.height}` : 'Custom size'}
            className="dm-start__customsize"
            onClick={() => setCustomOpen(true)}
          >
            {lastCustom ? `+\u00a0\u00a0${lastCustom.width} × ${lastCustom.height}` : '+\u00a0\u00a0Custom size'}
          </button>
        </div>
      </section>
      <div className="dm-start__main">
        {saved && onContinue ? <ContinueCard project={saved.project} images={saved.images} imageVersion={imageVersion} now={openedAt} onContinue={onContinue} /> : null}
        <section className="dm-start__templates" aria-labelledby="dm-start-templates">
          <h2 id="dm-start-templates" className="dm-start__heading">
            Start with a template
          </h2>
          <ul className="dm-start__cards">
            {TEMPLATES.map((t) => (
              <TemplateCard key={t.id} info={t} size={format} images={images} imageVersion={imageVersion} onOpen={() => open(t.id)} />
            ))}
          </ul>
        </section>
      </div>
      {customOpen ? <CustomSizeWindow initial={lastCustom ?? DEFAULT_CUSTOM} onUse={useCustom} onClose={closeCustom} /> : null}
      {intro ? <IntroGuide onDone={endIntro} /> : null}
    </main>
  )
}

/** The window's size, kept up to date. */
function useWindowSize(): { width: number; height: number } {
  const read = () => ({ width: typeof window === 'undefined' ? 1440 : window.innerWidth, height: typeof window === 'undefined' ? 1024 : window.innerHeight })
  const [size, setSize] = useState(read)
  useEffect(() => {
    const onResize = () => setSize(read())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return size
}

/** The size a format choice stands for. */
export function sizeOf(format: FormatChoice): { width: number; height: number } {
  return FORMAT_SIZES[format]
}
