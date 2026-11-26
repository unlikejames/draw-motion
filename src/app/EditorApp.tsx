import { useEffect, useMemo, useState } from 'react'
import { Editor } from '../editor/Editor'
import { loadSampleImages } from '../editor/canvas/PreviewCanvas'
import type { LoadImages } from '../editor/canvas/PreviewCanvas'
import { ImageLibrary } from '../editor/imageLibrary'
import { makeSampleScene } from '../editor/sampleScene'
import type { Scene } from '../render/scene'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { TEMPLATE_IMAGES } from '../templates/images'
import { templateImageIds } from '../templates/templates'
import { MIN_EDITOR_WIDTH } from './routes'
import { StartScreen } from './start/StartScreen'
import type { Opened } from './start/StartScreen'
import { loadTemplateImages } from '../editor/templateImages'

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
 * The editor with a starting scene (R2.4: a fresh history, so undo cannot go back past it). The template pictures it uses are
 * loaded from the files that ship with the app, and the Objects tiles can show them.
 */
export function EditorApp({ initial }: { initial?: Scene }) {
  const width = useWindowWidth()
  const scene = useMemo(() => initial ?? sampleScene(), [initial])
  const store = useMemo(() => createEditorStore(scene), [scene])
  const library = useMemo(() => {
    const lib = new ImageLibrary()
    for (const i of Object.values(TEMPLATE_IMAGES)) lib.setUrl(i.id, i.url)
    return lib
  }, [])
  const loadImages = useMemo<LoadImages>(() => {
    const ids = templateImageIds(scene)
    return async (images) => {
      await Promise.all([loadSampleImages(images), loadTemplateImages(images, ids)])
    }
  }, [scene])
  if (width < MIN_EDITOR_WIDTH) return <SmallScreenNote />
  return (
    <EditorStoreProvider store={store}>
      <Editor loadImages={loadImages} library={library} />
    </EditorStoreProvider>
  )
}

/**
 * The app: the start screen first (R1.5), then the editor with the chosen template. Reloading goes back to the start screen
 * (autosave is task 15).
 */
export function App() {
  const width = useWindowWidth()
  const [opened, setOpened] = useState<Opened | null>(null)
  if (width < MIN_EDITOR_WIDTH) return <SmallScreenNote />
  if (opened) return <EditorApp key={opened.template} initial={opened.scene} />
  if (devOpensSample()) return <EditorApp />
  return <StartScreen onOpen={setOpened} />
}
