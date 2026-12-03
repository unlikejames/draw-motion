import { preloadEditorPictures } from '../editor/preloadPictures'
import { imageIdsOf } from '../render/scene'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Editor } from '../editor/Editor'
import { loadSampleImages } from '../editor/canvas/PreviewCanvas'
import type { LoadImages } from '../editor/canvas/PreviewCanvas'
import { ImageLibrary } from '../editor/imageLibrary'
import { makeSampleScene } from '../editor/sampleScene'
import { loadTemplateImages } from '../editor/templateImages'
import type { Scene } from '../render/scene'
import { EditorStoreProvider } from '../store/StoreContext'
import { startAutosave } from '../store/autosave'
import { createEditorStore } from '../store/editorStore'
import { CANT_SAVE, MemoryShelf, appShelf, projectImageIds, singleShelf, snapshotProject, stamped, toRestored } from '../store/projectStorage'
import type { ProjectShelf, ProjectStorage, SavedProject } from '../store/projectStorage'
import { TEMPLATE_IMAGES } from '../templates/images'
import { TEMPLATES, buildTemplate } from '../templates/templates'
import { EditorTour } from './guide/EditorTour'
import { browserMemory, devGuideOverride, hasSeen, markSeen } from './guide/guideMemory'
import type { GuideMemory } from './guide/guideMemory'
import { MIN_EDITOR_WIDTH } from './routes'
import { StartScreen } from './start/StartScreen'
import { projectName } from './start/ProjectCard'
import { TOAST_ACTION_MS } from '../editor/Toasts'
import { readProjectFile } from '../store/projectFile'
import { landNextScene } from '../editor/canvas/SceneWave'
import type { Opened } from './start/StartScreen'
import type { SetupAsk, SetupOptions, SetupResult } from '../ai/setupClient'

export function SmallScreenNote() {
  return (
    <main className="dm-small-screen" role="status">
      <h1>Please open Draw Motion on a desktop</h1>
      <p>The editor needs a window at least {MIN_EDITOR_WIDTH} pixels wide. Open this page on a laptop or a desktop computer.</p>
    </main>
  )
}

function useWindowWidth(): number {
  const [width, setWidth] = useState(() => window.innerWidth)
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return width
}

/** The sample scene. In development, `?empty=1` opens it with no paths, for the visual check of the "No paths yet" card. */
function sampleScene() {
  const scene = makeSampleScene()
  const empty = import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('empty')
  return empty ? { ...scene, paths: [], objects: [] } : scene
}

/** In development, `?sample=1` or `?empty=1` skips the start screen and opens the sample scene (the visual-check harness). */
export function devOpensSample(search: string = typeof window === 'undefined' ? '' : window.location.search): boolean {
  if (!import.meta.env.DEV) return false
  const q = new URLSearchParams(search)
  return q.has('sample') || q.has('empty')
}

/**
 * In development, `?start=1` shows the start screen even when a project is saved, with storage in memory only, so the visual
 * check never reads or replaces the saved work.
 */
export function devOpensStart(search: string = typeof window === 'undefined' ? '' : window.location.search): boolean {
  if (!import.meta.env.DEV) return false
  return new URLSearchParams(search).has('start')
}

/**
 * In development, `?start=1&ai=hold` makes "Describe it" wait for ever after Send, so the visual check can take a picture of
 * the setting-up state (Figma 400:13104). Anywhere else: undefined (the real `/api/setup` client).
 */
export function devHoldRequest(search: string = typeof window === 'undefined' ? '' : window.location.search): ((ask: SetupAsk, opts?: SetupOptions) => Promise<SetupResult>) | undefined {
  if (!devOpensStart(search) || new URLSearchParams(search).get('ai') !== 'hold') return undefined
  return (_ask, opts) =>
    new Promise((resolve) => {
      opts?.signal?.addEventListener('abort', () => resolve({ kind: 'stopped' }))
    })
}

/** In development, `?start=1&format=post` (or `wide`) opens the start screen with that size picked, for the visual check. */
export function devStartFormat(search: string = typeof window === 'undefined' ? '' : window.location.search): 'reel' | 'post' | 'wide' {
  if (!devOpensStart(search)) return 'reel'
  const f = new URLSearchParams(search).get('format')
  return f === 'post' || f === 'wide' ? f : 'reel'
}

/** A library that knows every template picture's address (for the Objects tiles). */
export function newLibrary(): ImageLibrary {
  return withTemplateUrls(new ImageLibrary())
}

/** Teaches a library every template picture's address (a set-up scene's library starts with only its photo). */
export function withTemplateUrls(lib: ImageLibrary): ImageLibrary {
  for (const i of Object.values(TEMPLATE_IMAGES)) lib.setUrl(i.id, i.url)
  return lib
}

/**
 * The editor. `initial` starts a new project (R2.4: a fresh history; with `storage` it replaces the saved one, R11.4);
 * `restored` reopens the saved one (R11.2). With `storage` the project is saved as the user works (R11.1). Without either,
 * the sample scene (development and tests).
 */
/**
 * The step tour runs once, the first time someone opens the editor after the intro guide (James, 2026-11-27). Dev:
 * `?guide=1` always shows it, `?guide=0` never.
 */
function TourGate({ memory }: { memory: GuideMemory | null }) {
  const [open, setOpen] = useState(() => devGuideOverride() ?? (hasSeen('intro', memory) && !hasSeen('tour', memory)))
  const done = useCallback(() => {
    markSeen('tour', memory)
    setOpen(false)
  }, [memory])
  return open ? <EditorTour onDone={done} /> : null
}

export function EditorApp({
  initial,
  restored,
  library: given,
  storage,
  onHome,
  guideMemory = browserMemory(),
  initialFiles,
  sceneName,
}: {
  initial?: Scene
  /** The first scene's name for a new project: the template's ("New this week"), so the project is known by it. */
  sceneName?: string
  restored?: SavedProject
  /** Pictures a new project already uses (a set-up scene's photo), kept with it once the old project is cleared. */
  initialFiles?: { id: string; blob: Blob }[]
  library?: ImageLibrary
  storage?: ProjectStorage
  onHome?: () => void
  /** Where "the step tour was seen" is kept (the browser's local storage by default). */
  guideMemory?: GuideMemory | null
}) {
  // the saves that must land before the start screen reads the project back (the logo, R11.4)
  const pending = useRef<{ first: Promise<void>; flush: () => Promise<void> }>({ first: Promise.resolve(), flush: () => Promise.resolve() })
  const width = useWindowWidth()
  const library = useMemo(() => given ?? newLibrary(), [given])
  const store = useMemo(() => {
    if (restored) {
      const first = restored.scenes.find((s) => s.id === restored.currentSceneId) ?? restored.scenes[0]
      const s = createEditorStore(first?.scene ?? makeSampleScene(), { sceneId: first?.id, sceneName: first?.name })
      s.getState().restoreProject(toRestored(restored))
      return s
    }
    return createEditorStore(initial ?? sampleScene(), sceneName ? { sceneName } : {})
  }, [initial, restored, sceneName])

  useEffect(() => {
    if (!storage) return
    const autosave = startAutosave(store, storage)
    library.onAdded = (id, file) => autosave.saveImage(id, file)
    pending.current.flush = () => autosave.flush()
    if (!restored) {
      // a new project replaces the saved one
      pending.current.first = storage
        .clear()
        .then(() => storage.saveProject(stamped(snapshotProject(store.getState()), Date.now())))
        .then(() => Promise.all((initialFiles ?? []).map((f) => storage.saveImage(f.id, f.blob))))
        .then(() => undefined)
        .catch(() => {
          store.getState().showToast('error', CANT_SAVE)
        })
    }
    return () => {
      void autosave.flush()
      autosave.stop()
      library.onAdded = null
    }
    // initialFiles only matter for the first save of this new project, so they are not a reason to run again
  }, [store, storage, library, restored])

  const loadImages = useMemo<LoadImages>(() => {
    const scenes = restored ? restored.scenes.map((s) => s.scene) : [store.getState().document]
    const ids = [...new Set(scenes.flatMap((sc) => imageIdsOf(sc.objects)))]
    return async (images) => {
      await Promise.all([loadSampleImages(images), loadTemplateImages(images, ids)])
    }
  }, [restored, store])
  // straight back to the start screen, no question: the work is saved first, and "Pick up where you left off" brings it back
  const goHome = onHome
    ? () => {
        const { first, flush } = pending.current
        void first
          .then(() => flush())
          .catch(() => undefined)
          .then(onHome)
      }
    : undefined
  if (width < MIN_EDITOR_WIDTH) return <SmallScreenNote />
  return (
    <EditorStoreProvider store={store}>
      <Editor loadImages={loadImages} library={library} onHome={goHome}>
        <TourGate memory={guideMemory} />
      </Editor>
    </EditorStoreProvider>
  )
}

type Saved = { project: SavedProject; library: ImageLibrary }
/** A project kept in this browser, ready to open: its shelf id, data and pictures. */
type Kept = Saved & { id: string }
type Boot = { kind: 'loading' } | { kind: 'start'; projects: Kept[] } | { kind: 'new'; opened: Opened; n: number; id: string } | ({ kind: 'saved' } & Kept)

/** How many of the latest projects the start page shows. */
export const PROJECTS_SHOWN = 8

/**
 * In development, `?start=1&saved=1` puts a sample project in the in-memory shelf, so the visual check shows the
 * "Your projects" row without touching real saved work.
 */
export function devSeed(shelf: ProjectShelf, search: string = typeof window === 'undefined' ? '' : window.location.search): Promise<void> {
  if (!import.meta.env.DEV || !devOpensStart(search) || !new URLSearchParams(search).has('saved')) return Promise.resolve()
  const store = createEditorStore(buildTemplate('product-reveal', 'reel'), { sceneName: "Mary's sneaker reel" })
  store.getState().addScene(buildTemplate('price-tag-drop', 'reel'), 'Price drop')
  store.getState().switchScene(store.getState().scenes[0]?.id ?? '')
  return shelf.storage(shelf.newId()).saveProject(stamped(snapshotProject(store.getState()), Date.now() - 5 * 60_000))
}

/** Reads the saved project and puts its pictures back, ready to open. Null when there is none (or it cannot be read). */
export async function loadSaved(storage: ProjectStorage): Promise<{ project: SavedProject; library: ImageLibrary } | null> {
  const project = await storage.loadProject()
  if (!project) return null
  return { project, library: await libraryFor(project, storage) }
}

/** A project's pictures, read back from its storage. */
async function libraryFor(project: SavedProject, storage: ProjectStorage): Promise<ImageLibrary> {
  const library = newLibrary()
  await Promise.all(
    projectImageIds(project).map(async (id) => {
      const blob = await storage.loadImage(id).catch(() => null)
      if (blob) await library.restoreFile(id, blob)
    }),
  )
  return library
}

/** The latest projects on the shelf, each with its pictures (for the start page's cards and for opening). */
export async function loadShelf(shelf: ProjectShelf, limit = PROJECTS_SHOWN): Promise<Kept[]> {
  const listed = (await shelf.list()).slice(0, limit)
  return Promise.all(listed.map(async ({ id, project }) => ({ id, project, library: withTemplateUrls(await libraryFor(project, shelf.storage(id))) })))
}

/**
 * Open file (James, 2 Dec): reads a saved .drawmotion file, puts its pictures back and keeps it in `storage` as a project of
 * its own. Null when the file is not a project.
 */
export async function openProjectFile(file: Blob, storage: ProjectStorage): Promise<Saved | null> {
  const read = await readProjectFile(file)
  if (!read) return null
  const { project, pictures } = read
  const library = newLibrary()
  await Promise.all([...pictures].map(([id, blob]) => library.restoreFile(id, blob)))
  try {
    await storage.clear()
    await storage.saveProject(project)
    await Promise.all([...pictures].map(([id, blob]) => storage.saveImage(id, blob)))
  } catch {
    // it still opens; autosave reports trouble saving as usual
  }
  return { project, library: withTemplateUrls(library) }
}

/**
 * The app: always the start screen first (R11.2, v8), with "Your projects" when projects are kept in this browser; then the
 * editor with the chosen template, a kept project or an opened file. Each project saves to its own place on the shelf, so a
 * new one never erases another (James, 2 Dec). The editor's logo comes back here (R11.4).
 */
export function App({ storage: given, shelf: givenShelf }: { storage?: ProjectStorage; shelf?: ProjectShelf }) {
  const width = useWindowWidth()
  const shelf = useMemo(() => givenShelf ?? (given ? singleShelf(given) : devOpensStart() ? new MemoryShelf() : appShelf()), [given, givenShelf])
  const sample = devOpensSample()
  const [boot, setBoot] = useState<Boot>(() => (sample ? { kind: 'start', projects: [] } : { kind: 'loading' }))
  // the editor's pictures load while the start screen is open, so none pop in late
  useEffect(() => preloadEditorPictures(), [])
  // read the shelf again each time the start screen comes back (the editor's logo)
  const [visit, setVisit] = useState(0)
  const seeded = useRef<Promise<void> | null>(null)
  const home = () => {
    setBoot({ kind: 'loading' })
    setVisit((v) => v + 1)
  }
  useEffect(() => {
    if (sample) return
    let alive = true
    seeded.current ??= devSeed(shelf)
    seeded.current
      .then(() => loadShelf(shelf))
      .then((projects) => alive && setBoot((b) => (b.kind === 'loading' ? { kind: 'start', projects } : b)))
      .catch(() => alive && setBoot((b) => (b.kind === 'loading' ? { kind: 'start', projects: [] } : b)))
    return () => {
      alive = false
    }
  }, [shelf, sample, visit])

  // a deleted project, kept here a few seconds so Undo can put it back (James, 2 Dec)
  const [removed, setRemoved] = useState<{ kept: Kept; n: number } | null>(null)
  useEffect(() => {
    if (!removed) return
    const t = setTimeout(() => setRemoved((r) => (r === removed ? null : r)), TOAST_ACTION_MS)
    return () => clearTimeout(t)
  }, [removed])
  const deleteProject = (id: string) => {
    if (boot.kind !== 'start') return
    const kept = boot.projects.find((p) => p.id === id)
    if (!kept) return
    setBoot({ kind: 'start', projects: boot.projects.filter((p) => p.id !== id) })
    setRemoved({ kept, n: Date.now() })
    void shelf.remove(id).catch(() => undefined)
  }
  const undoDelete = () => {
    const r = removed
    if (!r) return
    setRemoved(null)
    const { kept: k } = r
    const storage = shelf.storage(k.id)
    void (async () => {
      try {
        await storage.saveProject(k.project)
        await Promise.all(projectImageIds(k.project).map(async (imageId) => {
          const file = k.library.fileFor(imageId)
          if (file) await storage.saveImage(imageId, file)
        }))
      } catch {
        // it still comes back on the page; a later save tries again
      }
    })()
    setBoot((b) => (b.kind === 'start' ? { kind: 'start', projects: [...b.projects, k].sort((a, z) => (z.project.savedAt ?? 0) - (a.project.savedAt ?? 0)) } : b))
  }

  const kept = boot.kind === 'start' ? boot.projects : null
  const cards = useMemo(() => (kept ?? []).map((p) => ({ id: p.id, project: p.project, images: p.library.store })), [kept])

  if (width < MIN_EDITOR_WIDTH) return <SmallScreenNote />
  // the dev sample never saves, so it has no way back to the start screen (its logo is a plain picture)
  if (sample) return <EditorApp />
  if (boot.kind === 'loading') return <main className="dm-start" aria-busy="true" aria-label="Opening your project" />
  if (boot.kind === 'saved') return <EditorApp key={boot.id} restored={boot.project} library={boot.library} storage={shelf.storage(boot.id)} onHome={home} />
  if (boot.kind === 'new') {
    const { scene, library, files, template } = boot.opened
    const named = template && template !== 'blank' ? TEMPLATES.find((t) => t.id === template)?.name : undefined
    return <EditorApp key={boot.n} initial={scene} library={library} initialFiles={files} storage={shelf.storage(boot.id)} onHome={home} sceneName={named} />
  }
  // the start screen first (v8, 310:598); kept projects show as "Your projects" above the templates
  return (
    <>
    <StartScreen
      initialFormat={devStartFormat()}
      request={devHoldRequest()}
      projects={cards}
      onDeleteProject={deleteProject}
      onOpenProject={(id) => {
        const kept = boot.projects.find((p) => p.id === id)
        if (kept) setBoot({ kind: 'saved', ...kept })
      }}
      onOpenFile={async (file) => {
        const id = shelf.newId()
        const opened = await openProjectFile(file, shelf.storage(id))
        if (!opened) return "That file isn't a Draw Motion project"
        setBoot({ kind: 'saved', id, ...opened })
        return null
      }}
      onOpen={(opened) => {
        // a blank scene (any size) lands with the new-scene wave, as Create scene does (James, 2 Dec)
        if (opened.template === 'blank') landNextScene()
        setBoot({ kind: 'new', opened: opened.library ? { ...opened, library: withTemplateUrls(opened.library) } : opened, n: Date.now(), id: shelf.newId() })
      }}
    />
    {removed ? (
      <div className="dm-start__toasts" role="status" aria-live="polite">
        <div className="dm-toast dm-toast--hint">
          <span>{projectName(removed.kept.project)} deleted</span>
          <button type="button" className="dm-toast__action dm-hit" onClick={undoDelete}>
            Undo
          </button>
        </div>
      </div>
    ) : null}
    </>
  )
}
