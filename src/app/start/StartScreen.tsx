import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { startLayout } from './startLayout'
import { Squircle } from '../../ui/Squircle'
import { IntroGuide } from '../guide/IntroGuide'
import { browserMemory, devGuideOverride, hasSeen, markSeen } from '../guide/guideMemory'
import type { GuideMemory } from '../guide/guideMemory'
import ground from './assets/graveyard/ground.svg'
import { Haunting } from './Haunting'
import gravesLeft from './assets/graveyard/left.svg'
import gravesRight from './assets/graveyard/right.svg'
import { NightSky } from '../../editor/sky/NightSky'
import { ImageLibrary } from '../../editor/imageLibrary'
import { ImageStore } from '../../render/imageStore'
import { FORMAT_SIZES } from '../../render/scene'
import type { FormatId, Scene } from '../../render/scene'
import { TEMPLATES, buildTemplate, closestFormat } from '../../templates/templates'
import type { TemplateId } from '../../templates/templates'
import { logRepair } from '../../ai/devLog'
import { ResultStage } from '../../editor/stage/ResultStage'
import { buildFromPlan } from '../../ai/buildFromPlan'
import type { PlanPhoto } from '../../ai/buildFromPlan'
import { repairPlan } from '../../ai/plan'
import type { Plan } from '../../ai/plan'
import type { SetupAsk, SetupOptions, SetupResult } from '../../ai/setupClient'
import logo from './assets/logo.svg'
import web from './assets/web-v8.svg?raw'
import { ProjectCard } from './ProjectCard'
import { TypedTitle } from './TypedTitle'
import { BannerWave } from './BannerWave'
import { CustomSizeWindow } from './CustomSizeWindow'
import { aiEnabled } from '../../config'
import { DescribeBox } from './DescribeBox'
import { SizePicker } from './SizePicker'
import type { SizeChoice } from './DescribeBox'
import { loadLastCustom, saveLastCustom } from './customSize'
import type { Size } from './customSize'
import { projectImageIds } from '../../store/projectStorage'
import type { SavedProject } from '../../store/projectStorage'
import { TemplateCard } from './TemplateCard'
import { loadTemplateImages } from '../../editor/templateImages'
import { PROJECT_FILE_EXT } from '../../store/projectFile'

export type FormatChoice = FormatId

/** One spider web (the project's own Figma export, v8) as inline markup, its ids prefixed with its side so the two never clash. */
export function webMarkup(side: 'left' | 'right'): string {
  return web.replaceAll('_18_598', `_dm-web-${side}`)
}

/** The Custom size window opens with the last size used, or this one. */
export const DEFAULT_CUSTOM: Size = { width: 1200, height: 800 }

/** What the start screen hands the app when a template or a set-up scene is opened. */
export interface Opened {
  /** The template that was opened; absent for a scene the AI designed (it has no template). */
  template?: TemplateId
  scene: Scene
  /** "Describe it" with a photo: the pictures the scene already uses, and their files to keep with the project. */
  library?: ImageLibrary
  files?: { id: string; blob: Blob }[]
}

/** The real size of a size choice. */
export function sizeOfChoice(choice: SizeChoice): Size {
  return choice.kind === 'custom' ? choice.size : FORMAT_SIZES[choice.id]
}

/**
 * The template pictures, decoded once for the whole visit: coming back to the start screen from the editor shows the tiles
 * straight away instead of blank screens while the pictures decode again (James, 2 Dec).
 */
let sharedTileImages: ImageStore | null = null
function tileImages(): ImageStore {
  sharedTileImages ??= new ImageStore()
  return sharedTileImages
}

/** No projects yet: one shared empty list, so the start screen does not reload its pictures on every render. */
const NO_PROJECTS: readonly never[] = []
/** At most this many projects show, after the blank tile: one row, like the templates. */
const PROJECT_CARDS = 4
const BLANK_INFO = TEMPLATES.find((t) => t.id === 'blank') as (typeof TEMPLATES)[number]

/**
 * The start screen (Figma 360:7525 "Describe it"): the Draw Motion logo; the banner "What are you making today?" with the
 * prompt box (its size chip picks the size for everything, Custom opens the Custom size window 321:6020) and the "Try:"
 * chips; then "Start with a template" with the Continue pill on its right when a project is saved, and the five tiles. A tile
 * opens the editor with that template at the picked size; a description opens the scene it set up (Spec 5). Halloween
 * touches: the night sky with its shooting stars, the two spider webs, the peeking ghost and the graveyard.
 */
export function StartScreen({
  onOpen,
  images: given,
  projects = NO_PROJECTS,
  onOpenProject,
  onDeleteProject,
  onOpenFile,
  now = Date.now,
  initialFormat = 'reel',
  memory,
  guideMemory = browserMemory(),
  request,
  makeLibrary = () => new ImageLibrary(),
}: {
  onOpen: (opened: Opened) => void
  images?: ImageStore
  /** The projects kept in this browser, latest first ("Your projects", James 2 Dec). */
  projects?: readonly { id: string; project: SavedProject; images: ImageStore }[]
  onOpenProject?: (id: string) => void
  /** Right-click Delete project on a card (James, 2 Dec); the app offers Undo. */
  onDeleteProject?: (id: string) => void
  /** Open file (James, 2 Dec): a .drawmotion file the user saved. Resolves with an error line when it cannot be opened. */
  onOpenFile?: (file: File) => Promise<string | null>
  now?: () => number
  initialFormat?: FormatChoice
  /** Where the last custom size is kept (the browser's local storage by default). */
  memory?: Pick<Storage, 'getItem' | 'setItem'> | null
  /** Where "the intro guide was seen" is kept (the browser's local storage by default). */
  guideMemory?: GuideMemory | null
  /** Asks for a motion plan (the `/api/setup` client by default). */
  request?: (ask: SetupAsk, opts?: SetupOptions) => Promise<SetupResult>
  /** A new picture library for a set-up scene's photo. */
  makeLibrary?: () => ImageLibrary
}) {
  const [size, setSize] = useState<SizeChoice>({ kind: 'format', id: initialFormat })
  const [busy, setBusy] = useState(false)
  // while it sets up, the faded templates cannot be clicked or reached with Tab
  const main = useRef<HTMLDivElement>(null)
  useEffect(() => {
    main.current?.toggleAttribute('inert', busy)
  }, [busy])
  // the intro guide opens once, the first time (Figma 338:7960)
  const [intro, setIntro] = useState(() => devGuideOverride() ?? !hasSeen('intro', guideMemory))
  const endIntro = () => {
    markSeen('intro', guideMemory)
    setIntro(false)
  }
  const [lastCustom, setLastCustom] = useState<Size | null>(() => loadLastCustom(memory))
  const [customOpen, setCustomOpen] = useState(false)
  // the result stage (Figma 06) while a described scene is on it; its box is remade when the stage closes
  const [stage, setStage] = useState<{ scene: Scene; plan: Plan; images: ImageStore; standIn: boolean; open: Pick<Opened, 'library' | 'files'> } | null>(null)
  const [describeKey, setDescribeKey] = useState(0)
  // the AI setup is hidden unless AI_ENABLED (src/config.ts): then the band holds the size row instead of the prompt box
  const ai = aiEnabled()
  const opener = useRef<HTMLElement | null>(null)
  const images = useMemo(() => given ?? tileImages(), [given])
  const [imageVersion, setImageVersion] = useState(0)
  const [openedAt] = useState(now)
  // Your projects | Templates: projects first when there are any (to carry on), else just the templates
  const shelfTab = projects.length > 0
  const [tab, setTab] = useState<'projects' | 'templates'>('projects')

  useEffect(() => {
    let alive = true
    const loads = [loadTemplateImages(images)]
    for (const p of projects) {
      const ids = projectImageIds(p.project)
      if (ids.length) loads.push(loadTemplateImages(p.images, ids))
    }
    void Promise.all(loads).then(() => alive && setImageVersion((v) => v + 1))
    return () => {
      alive = false
    }
  }, [images, projects])

  // Open project: the button, or a project file dropped anywhere on the start screen
  const picker = useRef<HTMLInputElement>(null)
  const [openError, setOpenError] = useState<string | null>(null)
  const openFile = async (file: File) => {
    if (!onOpenFile) return
    setOpenError(await onOpenFile(file))
  }
  useEffect(() => {
    if (!onOpenFile) return
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    const drop = (e: DragEvent) => {
      const file = e.dataTransfer?.files?.[0]
      if (!file || !file.name.toLowerCase().endsWith(PROJECT_FILE_EXT)) return
      e.preventDefault()
      void openFileRef.current(file)
    }
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
  }, [onOpenFile])
  const openFileRef = useRef(openFile)
  openFileRef.current = openFile

  const open = (id: TemplateId) => onOpen({ template: id, scene: buildTemplate(id, size.kind === 'custom' ? size.size : size.id) })
  const openCustom = () => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setCustomOpen(true)
  }
  const closeCustom = () => {
    setCustomOpen(false)
    opener.current?.focus()
  }
  // "Use this size": remembered, and it becomes the size for the box and the tiles
  const useCustom = (picked: Size) => {
    saveLastCustom(picked, memory)
    setLastCustom(picked)
    setSize({ kind: 'custom', size: picked })
    closeCustom()
  }

  // the steps are done: the photo goes into a new picture library (it never leaves the browser), then the scene opens
  const openPlan = async (plan: Plan, file: File | null, standIn = false) => {
    let library: ImageLibrary | undefined
    let photo: PlanPhoto | undefined
    if (file) {
      const lib = makeLibrary()
      const id = await lib.addFile(file).catch(() => null)
      const entry = id ? lib.store.get(id) : undefined
      if (id && entry) {
        library = lib
        photo = { imageId: id, width: entry.width, height: entry.height, fileName: file.name }
      }
    }
    // the plan is repaired against the real frame (its size, and whether there is a photo), never replaced by a template;
    // a plan with nothing left to draw is an error the box shows (it keeps the prompt), not a fallback scene
    const frame = sizeOfChoice(size)
    const { plan: safe, fixes } = repairPlan(plan, { width: frame.width, height: frame.height, hasPhoto: photo !== undefined })
    logRepair('start screen', plan, safe, fixes)
    if (safe.objects.length === 0) throw new Error('nothing to draw')
    const scene = buildFromPlan(safe, { size: frame, photo })
    // the result opens on the stage (Figma 06): the seller watches it, asks for changes, then "Use this" opens the editor
    setStage({ scene, plan: safe, images: library?.store ?? images, standIn, open: { ...(library && photo && file ? { library, files: [{ id: photo.imageId, blob: file }] } : {}) } })
  }

  // never scrolls: fit everything in the window (startLayout.ts)
  const win = useWindowSize()
  const layout = startLayout(win.width, win.height)
  const fitStyle = { '--dm-start-gap': String(layout.gap), '--dm-start-k': String(layout.scale), '--dm-start-offset': `${layout.offset}px` } as CSSProperties
  const tileSize: FormatId = size.kind === 'custom' ? closestFormat(size.size) : size.id

  // Open file…: on the "Your projects" heading when there are projects, else on the templates' (James, 2 Dec; 559:12129)
  const openButton = onOpenFile ? (
    <>
      {openError ? (
        <span className="dm-start__openerror" role="alert">
          {openError}
        </span>
      ) : null}
      <button type="button" className="dm-pill dm-start__open" onClick={() => picker.current?.click()}>
        <span className="dm-pill__label">Open file…</span>
      </button>
      <input
        ref={picker}
        type="file"
        accept={`${PROJECT_FILE_EXT},application/json`}
        hidden
        aria-label="Choose a project file"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (file) void openFile(file)
        }}
      />
    </>
  ) : null

  return (
    <main className="dm-start" aria-label="Start" style={fitStyle}>
      {/* a few shooting stars at a time, behind the banner and the cards; none with reduced motion */}
      <NightSky shower />
      {/* the start screen's own graveyard (Figma 333:6305): the ground strip and two small groups at the far edges */}
      <img className="dm-start__ground" src={ground} alt="" aria-hidden="true" />
      <img className="dm-start__graves dm-start__graves--left" src={gravesLeft} alt="" aria-hidden="true" />
      <img className="dm-start__graves dm-start__graves--right" src={gravesRight} alt="" aria-hidden="true" />
      <Haunting />
      <header className="dm-start__top">
        <img className="dm-start__logo" src={logo} alt="Draw Motion" width={171} height={51} />
      </header>
      {/* 32 px corners at Figma's 60% smoothing (400:12275) */}
      <Squircle as="section" className={ai ? 'dm-start__band' : 'dm-start__band dm-start__band--plain'} radius={32} aria-labelledby="dm-start-title">
        {/* the distortion wave's glow, hairline and sparkles run round the banner in a loop (James, 3 Dec) */}
        <BannerWave>
          {/* drawn inline so the pumpkin and the star can bounce on their threads; each copy gets its own ids */}
          <span className="dm-start__web dm-start__web--left" aria-hidden="true" dangerouslySetInnerHTML={{ __html: webMarkup('left') }} />
          <span className="dm-start__web dm-start__web--right" aria-hidden="true" dangerouslySetInnerHTML={{ __html: webMarkup('right') }} />
          <h1 id="dm-start-title" className="dm-start__title">
            <TypedTitle />
          </h1>
          {ai ? (
            <DescribeBox key={describeKey} size={size} onSize={setSize} onCustom={openCustom} onBusy={setBusy} onReady={openPlan} request={request} />
          ) : (
            <SizePicker size={size} onSize={setSize} onCustom={openCustom} />
          )}
        </BannerWave>
      </Squircle>
      <div ref={main} className={busy ? 'dm-start__main dm-start__main--busy' : 'dm-start__main'} aria-busy={busy || undefined}>
        <section className="dm-start__templates" aria-labelledby={shelfTab ? 'dm-start-tab-' + tab : 'dm-start-templates'}>
          <div className="dm-start__headrow">
            {shelfTab ? (
              // with projects kept, the row is two tabs (James, 2 Dec, after Canva and Coda): the page still fits one screen
              <div className="dm-start__tabs" role="tablist" aria-label="Start">
                {(['projects', 'templates'] as const).map((t) => (
                  <button
                    key={t}
                    id={'dm-start-tab-' + t}
                    type="button"
                    role="tab"
                    aria-selected={tab === t}
                    className={tab === t ? 'dm-start__tab dm-start__tab--on' : 'dm-start__tab'}
                    onClick={() => setTab(t)}
                  >
                    {t === 'projects' ? (
                      'Your projects'
                    ) : (
                      <>
                        {/* a sparkle that twinkles now and then, so the templates are never forgotten (James, 3 Dec) */}
                        <svg className="dm-start__sparkle" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                          <path className="dm-start__sparkle-big" d="M8 1.5L9.5 5.5L13.5 7L9.5 8.5L8 12.5L6.5 8.5L2.5 7L6.5 5.5L8 1.5Z" />
                          <path className="dm-start__sparkle-small" d="M13 11L13.6 12.4L15 13L13.6 13.6L13 15L12.4 13.6L11 13L12.4 12.4L13 11Z" />
                        </svg>
                        Templates
                      </>
                    )}
                  </button>
                ))}
              </div>
            ) : (
              <h2 id="dm-start-templates" className="dm-start__heading">
                Start with a template
              </h2>
            )}
            <div className="dm-start__headside">{openButton}</div>
          </div>
          <ul key={shelfTab ? tab : "templates"} className="dm-start__cards" role={shelfTab ? 'tabpanel' : undefined} aria-labelledby={shelfTab ? 'dm-start-tab-' + tab : undefined}>
            {shelfTab && tab === 'projects' ? (
              <>
                {/* a new one first, so even one project fills the row with something to do (Recraft, MagicPath) */}
                <TemplateCard key="blank" info={BLANK_INFO} size={tileSize} images={images} imageVersion={imageVersion} onOpen={() => open('blank')} />
                {projects.slice(0, PROJECT_CARDS).map((p) => (
                  <ProjectCard key={p.id} project={p.project} images={p.images} imageVersion={imageVersion} now={openedAt} onOpen={() => onOpenProject?.(p.id)} onDelete={onDeleteProject ? () => onDeleteProject(p.id) : undefined} />
                ))}
              </>
            ) : (
              TEMPLATES.map((t) => <TemplateCard key={t.id} info={t} size={tileSize} images={images} imageVersion={imageVersion} onOpen={() => open(t.id)} />)
            )}
          </ul>
        </section>
      </div>
      {customOpen ? <CustomSizeWindow initial={lastCustom ?? DEFAULT_CUSTOM} onUse={useCustom} onClose={closeCustom} /> : null}
      {intro ? <IntroGuide onDone={endIntro} /> : null}
      {ai && stage ? (
        <ResultStage
          scene={stage.scene}
          plan={stage.plan}
          standIn={stage.standIn}
          images={stage.images}
          onUse={(scene) => onOpen({ scene, ...stage.open })}
          onClose={() => {
            setStage(null)
            setBusy(false)
            setDescribeKey((k) => k + 1)
          }}
        />
      ) : null}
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
