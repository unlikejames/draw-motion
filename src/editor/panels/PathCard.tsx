import { useMemo } from 'react'
import { objectsOnPath } from '../../render/scene'
import { setSpacing } from '../../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { Slider } from '../../ui'
import { figma } from '../figma'
import { objectLabel } from '../objectLabel'
import { COMING_SOON } from '../TopBar'
import { ObjectPicture } from './ObjectPicture'

/** The Path card (Figma 33:1802): what rides on the selected path, and the gap between the objects. */
export function PathCard({ pathId }: { pathId: string }) {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const path = scene.paths.find((p) => p.id === pathId)
  const objects = useMemo(() => objectsOnPath(scene, pathId), [scene, pathId])
  if (!path) return null

  return (
    <section className="dm-panel dm-card dm-card--path" aria-labelledby="dm-path-title">
      <h2 id="dm-path-title" className="dm-panel__title">
        Path
      </h2>
      <div className="dm-path__body">
        <div className="dm-path__objects">
          <p className="dm-card__label">Add Motion Object</p>
          <div className="dm-tray">
            <ul className="dm-tray__list" aria-label="Motion objects on this path">
              {objects.map((object) => (
                <li key={object.id} className="dm-tile" aria-label={objectLabel(object)}>
                  <ObjectPicture object={object} size={object.kind === 'image' ? 32 : 34} />
                  <button type="button" className="dm-tile__remove" aria-label={`Remove ${objectLabel(object)}`} aria-disabled="true" title={COMING_SOON}>
                    <img src={figma.tileCancel} alt="" />
                  </button>
                </li>
              ))}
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
