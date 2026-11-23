import { useEditor } from '../../store/StoreContext'
import { FeelCard } from './FeelCard'
import { PathCard } from './PathCard'

/** The right column: Path, then Feel (or Pause point when one is selected), then Motion. */
export function RightPanel() {
  const selectedPathId = useEditor((s) => s.selectedPathId)
  const pauseSelected = useEditor((s) => s.selectedPause !== null)
  const exists = useEditor((s) => s.document.paths.some((p) => p.id === s.selectedPathId))
  return (
    <aside className="dm-right" aria-label="Settings for the selected path">
      {selectedPathId !== null && exists ? (
        <>
          <PathCard pathId={selectedPathId} />
          {pauseSelected ? null : <FeelCard pathId={selectedPathId} />}
        </>
      ) : (
        <section className="dm-panel dm-card">
          <p className="dm-card__label">Pick a path to change how it moves.</p>
        </section>
      )}
    </aside>
  )
}
