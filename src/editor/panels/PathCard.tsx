import { useMemo } from 'react'
import { objectsOnPath } from '../../render/scene'
import { setShowLine, setSpacing } from '../../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { Slider } from '../../ui'
import { figma } from '../figma'
import { objectLabel } from '../objectLabel'
import { COMING_SOON } from '../TopBar'
import { ObjectPicture } from './ObjectPicture'

export const SHOW_LINE_HINT = "Hide this path's line while you edit. It never appears in your video."

/**
 * The Path card (Figma 36:1627): the header has the title and the "Show line" switch; then the tray with the Image and Shape
 * add tiles first, followed by the objects in train order; then the Spacing slider.
 */
export function PathCard({ pathId }: { pathId: string }) {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const path = scene.paths.find((p) => p.id === pathId)
  const objects = useMemo(() => objectsOnPath(scene, pathId), [scene, pathId])
  if (!path) return null
  const showLine = path.showLine !== false

  return (
    <section className="dm-panel dm-card dm-card--path" aria-labelledby="dm-path-title">
      <div className="dm-card__header">
        <h2 id="dm-path-title" className="dm-panel__title dm-card__title">
          Path
        </h2>
        <div className="dm-switch-row" title={SHOW_LINE_HINT}>
          <span id="dm-show-line-label" className="dm-switch-row__label">
            Show line
          </span>
          <button
            type="button"
            role="switch"
            id="dm-show-line"
            className="dm-switch"
            aria-checked={showLine}
            aria-labelledby="dm-show-line-label"
            aria-describedby="dm-show-line-hint"
            title={SHOW_LINE_HINT}
            onClick={() => store.getState().edit(setShowLine(pathId, !showLine))}
          >
            <img src={showLine ? figma.motion.switchOn : figma.motion.switchOff} alt="" width={39} height={24} />
          </button>
          <span id="dm-show-line-hint" className="dm-visually-hidden">
            {SHOW_LINE_HINT}
          </span>
        </div>
      </div>
      <div className="dm-path__body">
        <div className="dm-path__objects">
          <p className="dm-card__label">Add Motion Object</p>
          <div className="dm-tray">
            <ul className="dm-tray__list" aria-label="Add Motion Object and the objects on this path">
              <li>
                <button type="button" className="dm-tile dm-tile--add" aria-disabled="true" title={COMING_SOON}>
                  <img src={figma.plus.image} alt="" width={24} height={24} />
                  Image
                </button>
              </li>
              <li>
                <button type="button" className="dm-tile dm-tile--add" aria-disabled="true" title={COMING_SOON}>
                  <img src={figma.plus.shape} alt="" width={24} height={24} />
                  Shape
                </button>
              </li>
              {objects.map((object) => (
                <li key={object.id} className="dm-tile" aria-label={objectLabel(object)}>
                  <ObjectPicture object={object} size={object.kind === 'image' ? 32 : 34} />
                  <button type="button" className="dm-tile__remove" aria-label={`Remove ${objectLabel(object)}`} aria-disabled="true" title={COMING_SOON}>
                    <img src={figma.tileCancel} alt="" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <Slider
          label="Spacing"
          value={path.motion.spacing}
          min={0}
          max={100}
          hideValue
          format={(v) => `${Math.round(v)} percent`}
          onChange={(v) => store.getState().edit(setSpacing(pathId, v))}
          onGestureStart={() => store.getState().beginGesture()}
          onGestureEnd={() => store.getState().endGesture()}
        />
      </div>
    </section>
  )
}
