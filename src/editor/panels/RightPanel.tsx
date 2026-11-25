import { useEditor } from '../../store/StoreContext'
import { PathPanel } from './PathCard'

/**
 * The right column: one panel about one thing (Figma 262:598). A selected path shows the Path panel; a pause point is
 * edited in its popover on the canvas, so the panel stays on the path. Nothing selected: the Scene card (Spec 4 task 11).
 */
export function RightPanel() {
  const selectedPathId = useEditor((s) => s.selectedPathId)
  const exists = useEditor((s) => s.document.paths.some((p) => p.id === s.selectedPathId))
  return (
    <aside className="dm-right" aria-label="Settings for the selected path">
      {selectedPathId !== null && exists ? (
        <PathPanel pathId={selectedPathId} />
      ) : (
        <section className="dm-panel dm-card">
          <p className="dm-card__label">Pick a path to change how it moves.</p>
        </section>
      )}
    </aside>
  )
}
