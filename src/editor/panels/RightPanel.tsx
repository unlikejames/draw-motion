import { useEditor } from '../../store/StoreContext'
import { FeelCard } from './FeelCard'
import { MotionPanel } from './MotionPanel'
import { PathCard } from './PathCard'
import { PauseCard } from './PauseCard'

/** The right column: Path, then Feel (or Pause point when one is selected), then Motion. */
export function RightPanel() {
  const selectedPathId = useEditor((s) => s.selectedPathId)
  const selectedPause = useEditor((s) => s.selectedPause)
  const exists = useEditor((s) => s.document.paths.some((p) => p.id === s.selectedPathId))
  const showPause = selectedPause !== null && selectedPause.pathId === selectedPathId
  return (
    <aside className="dm-right" aria-label="Settings for the selected path">
      {selectedPathId !== null && exists ? (
        <>
          <PathCard pathId={selectedPathId} />
          {showPause ? <PauseCard pathId={selectedPause.pathId} pauseIndex={selectedPause.index} /> : <FeelCard pathId={selectedPathId} />}
          <MotionPanel pathId={selectedPathId} />
        </>
      ) : (
        <section className="dm-panel dm-card">
          <p className="dm-card__label">Pick a path to change how it moves.</p>
        </section>
      )}
    </aside>
  )
}
