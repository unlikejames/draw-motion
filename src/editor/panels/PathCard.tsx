import { useMemo } from 'react'
import { SAMPLE_IMAGE_URL } from '../../app/dev/devScene'
import { objectsOnPath } from '../../render/scene'
import type { MotionObject } from '../../render/scene'
import { setSpacing } from '../../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { Slider } from '../../ui'
import { objectLabel } from '../objectLabel'
import { COMING_SOON } from '../TopBar'

function PlusCircle({ colour }: { colour: string }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="10" fill={colour} />
      <path d="M12 7.5v9M7.5 12h9" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function Cross() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="7.5" fill="#FFFFFF" stroke="#1C1917" strokeWidth="1" />
      <path d="m5.3 5.3 5.4 5.4m0-5.4-5.4 5.4" stroke="#1C1917" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function ShapeDrawing({ shape, fill }: { shape: 'circle' | 'square' | 'star'; fill: string }) {
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {shape === 'circle' ? <circle cx="12" cy="12" r="9.5" fill={fill} /> : null}
      {shape === 'square' ? <rect x="3" y="3" width="18" height="18" rx="2" fill={fill} /> : null}
      {shape === 'star' ? <path d="m12 2 3 6.3 6.9.9-5 4.8 1.3 6.8L12 17.4l-6.2 3.4L7.1 14l-5-4.8 6.9-.9Z" fill={fill} /> : null}
    </svg>
  )
}

function ObjectPicture({ object }: { object: MotionObject }) {
  if (object.kind === 'image') return <img className="dm-tile__picture" src={SAMPLE_IMAGE_URL} alt="" width={54} height={54} />
  if (object.kind === 'shape') return <ShapeDrawing shape={object.shape} fill={object.fill} />
  return (
    <span className="dm-tile__text" style={{ color: object.fill }} aria-hidden="true">
      {object.text}
    </span>
  )
}

/** The Path card: what rides on the selected path, and the gap between the objects. */
export function PathCard({ pathId }: { pathId: string }) {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const path = scene.paths.find((p) => p.id === pathId)
  const objects = useMemo(() => objectsOnPath(scene, pathId), [scene, pathId])
  if (!path) return null

  return (
    <section className="dm-panel dm-card" aria-labelledby="dm-path-title">
      <h2 id="dm-path-title" className="dm-panel__title">
        Path
      </h2>
      <p className="dm-card__label">Add Motion Object</p>
      <div className="dm-tray">
        <ul className="dm-tray__list" aria-label="Motion objects on this path">
          {objects.map((object) => (
            <li key={object.id} className="dm-tile" aria-label={objectLabel(object)}>
              <ObjectPicture object={object} />
              <button type="button" className="dm-tile__remove" aria-label={`Remove ${objectLabel(object)}`} aria-disabled="true" title={COMING_SOON}>
                <Cross />
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="dm-tile dm-tile--add" aria-disabled="true" title={COMING_SOON}>
              <PlusCircle colour="#818CF8" />
              Image
            </button>
          </li>
          <li>
            <button type="button" className="dm-tile dm-tile--add" aria-disabled="true" title={COMING_SOON}>
              <PlusCircle colour="#D946EF" />
              Shape
            </button>
          </li>
        </ul>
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
    </section>
  )
}
