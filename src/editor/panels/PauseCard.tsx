import { objectsOnPath } from '../../render/scene'
import { removePause, setPauseSeconds } from '../../store/documentEdits'
import { HOLD_STEP, MAX_HOLD_SECONDS, holdFor } from '../../store/pauseHolds'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { objectLabel } from '../objectLabel'
import { ObjectPicture } from './ObjectPicture'

/** "1.5" and "3": whole seconds show no decimal. */
export function formatSeconds(seconds: number): string {
  return Number.isInteger(seconds) ? String(seconds) : seconds.toFixed(1)
}

function PauseBadge() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" focusable="false">
      <circle cx="11" cy="11" r="11" fill="#6366F1" />
      <rect x="7" y="6.5" width="2.8" height="9" rx="1" fill="#FFFFFF" />
      <rect x="12.2" y="6.5" width="2.8" height="9" rx="1" fill="#FFFFFF" />
    </svg>
  )
}

function CloseCircle() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" focusable="false">
      <circle cx="11" cy="11" r="10" fill="#FFFFFF" />
      <path d="m7.5 7.5 7 7m0-7-7 7" stroke="#1C1917" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function ChipBars() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
      <rect x="1.5" y="1" width="2.2" height="8" rx="0.8" fill="#FFFFFF" />
      <rect x="6.3" y="1" width="2.2" height="8" rx="0.8" fill="#FFFFFF" />
    </svg>
  )
}

/**
 * The Pause point card: who stops here and for how long. Each object has its own seconds.
 * 0 seconds means the object passes through: its chip hides and its row fades.
 */
export function PauseCard({ pathId, pauseIndex }: { pathId: string; pauseIndex: number }) {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const selectedObjectId = useEditor((s) => s.selectedPauseObjectId)
  const path = scene.paths.find((p) => p.id === pathId)
  const pause = path?.pauses[pauseIndex]
  if (!path || !pause) return null

  const objects = objectsOnPath(scene, pathId)
  const selected = objects.find((o) => o.id === selectedObjectId) ?? objects[0]
  const hold = selected ? holdFor(pause, selected.id) : 0
  const change = (seconds: number) => {
    if (selected) store.getState().edit(setPauseSeconds(pathId, pauseIndex, selected.id, seconds))
  }
  const remove = () => {
    store.getState().edit(removePause(pathId, pauseIndex))
    store.getState().selectPause(null)
  }

  return (
    <section className="dm-panel dm-card dm-card--pause" aria-labelledby="dm-pause-title">
      <header className="dm-pause__header">
        <PauseBadge />
        <h2 id="dm-pause-title" className="dm-panel__title dm-panel__title--bold dm-pause__title">
          Pause point
        </h2>
        <button type="button" className="dm-pause__close" aria-label="Remove pause point" title="Remove pause point" onClick={remove}>
          <CloseCircle />
        </button>
      </header>

      <ul className="dm-pause__rows" aria-label="Who stops here">
        {objects.map((object) => {
          const seconds = holdFor(pause, object.id)
          const isSelected = object.id === selected?.id
          const className = ['dm-pause-row', isSelected ? 'dm-pause-row--selected' : '', seconds === 0 ? 'dm-pause-row--passes' : ''].filter(Boolean).join(' ')
          return (
            <li key={object.id}>
              <button type="button" className={className} aria-pressed={isSelected} onClick={() => store.getState().selectPauseObject(object.id)}>
                <span className="dm-pause-row__thumb">
                  <ObjectPicture object={object} size={20} />
                </span>
                <span className="dm-pause-row__name">{objectLabel(object)}</span>
                {seconds > 0 ? (
                  <span className="dm-chip">
                    <ChipBars />
                    {formatSeconds(seconds)}s
                  </span>
                ) : null}
              </button>
            </li>
          )
        })}
      </ul>

      <div className="dm-stepper" role="group" aria-label={selected ? `Seconds for ${objectLabel(selected)}` : 'Seconds'}>
        <button type="button" className="dm-stepper__button" aria-label="Less time" disabled={!selected || hold <= 0} onClick={() => change(hold - HOLD_STEP)}>
          −
        </button>
        <output className="dm-stepper__value" aria-live="polite">
          <span className="dm-stepper__number">{formatSeconds(hold)}</span>
          <span className="dm-stepper__unit">sec</span>
        </output>
        <button type="button" className="dm-stepper__button" aria-label="More time" disabled={!selected || hold >= MAX_HOLD_SECONDS} onClick={() => change(hold + HOLD_STEP)}>
          +
        </button>
      </div>
    </section>
  )
}
