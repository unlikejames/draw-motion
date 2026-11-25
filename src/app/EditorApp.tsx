import { useEffect, useMemo, useState } from 'react'
import { Editor } from '../editor/Editor'
import { makeSampleScene } from '../editor/sampleScene'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { MIN_EDITOR_WIDTH } from './routes'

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
function startScene() {
  const scene = makeSampleScene()
  const empty = import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('empty')
  return empty ? { ...scene, paths: [], objects: [] } : scene
}

/** The start address. Shows the editor, or a friendly note on a small screen. */
export function EditorApp() {
  const width = useWindowWidth()
  const store = useMemo(() => createEditorStore(startScene()), [])
  if (width < MIN_EDITOR_WIDTH) return <SmallScreenNote />
  return (
    <EditorStoreProvider store={store}>
      <Editor />
    </EditorStoreProvider>
  )
}
