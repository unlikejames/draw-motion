import { useEditor } from '../store/StoreContext'

/** The editor screen. The layout comes in task 8; this is the stand-in until then. */
export function Editor() {
  const pathCount = useEditor((s) => s.document.paths.length)
  return (
    <main className="dm-editor">
      <h1>Draw Motion</h1>
      <p>{pathCount} paths</p>
    </main>
  )
}
