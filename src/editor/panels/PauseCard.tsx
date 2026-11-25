import { objectsOnPath } from '../../render/scene'
import { setPauseSeconds } from '../../store/documentEdits'
import { HOLD_STEP, MAX_HOLD_SECONDS, formatSeconds, holdFor } from '../../store/pauseHolds'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { objectLabel } from '../objectLabel'
import { figma } from '../figma'
import { ObjectPicture } from './ObjectPicture'
import { SecondsField } from './SecondsField'

export { formatSeconds } from '../../store/pauseHolds'

/**
 * The Pause point card: who stops here and for how long. Each object has its own seconds.
 * 0 seconds means the object passes through: its chip hides and its row fades. The seconds can be typed (0-600, decimals) or
 * stepped with - and +. There is no remove button here: the x badge on the marker removes it (James, 2026-11-25).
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

  return (
    <section className="dm-panel dm-card dm-card--pause" aria-labelledby="dm-pause-title">
      <header className="dm-pause__header">
        <img className="dm-pause__badge" src={figma.pause.badge} alt="" width={22} height={22} />
        <h2 id="dm-pause-title" className="dm-panel__title dm-panel__title--bold dm-pause__title">
          Pause point
        </h2>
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
                    <img src={figma.pause.chipBars} alt="" width={10} height={10} />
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
        <SecondsField key={`${pathId}:${pauseIndex}:${selected?.id ?? ''}`} value={hold} disabled={!selected} label={selected ? `Seconds for ${objectLabel(selected)}` : 'Seconds'} onChange={change} />
        <button type="button" className="dm-stepper__button" aria-label="More time" disabled={!selected || hold >= MAX_HOLD_SECONDS} onClick={() => change(hold + HOLD_STEP)}>
          +
        </button>
      </div>
    </section>
  )
}
