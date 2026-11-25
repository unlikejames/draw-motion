import type { MotionObject } from '../../render/scene'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { figma } from '../figma'
import { objectLabel } from '../objectLabel'
import { ObjectPicture } from './ObjectPicture'
import { useReplacePicture } from './useReplacePicture'

/**
 * Only a picture can be replaced by choosing a file. A shape or a word has no picture to swap (changing its colour or
 * text belongs to the object's own card), so those tiles show no overlay.
 */
export function canReplace(object: MotionObject): boolean {
  return object.kind === 'image'
}

/**
 * One added object in the Path card's tray (Figma 36:1634). Hovering or focusing a picture shows the "replace" overlay
 * (Figma "Hover on added objects", 193:18316). The remove mark stays on top of it.
 */
export function ObjectTile({ object, name = objectLabel(object) }: { object: MotionObject; name?: string }) {
  const store = useEditorStoreApi()
  const replace = useReplacePicture(object.id, name)
  const selected = useEditor((s) => s.selectedObjectId === object.id)

  return (
    <li className={selected ? 'dm-tile dm-tile--selected' : 'dm-tile'} aria-label={name}>
      {/* The whole tile selects the object (R4.1); its box shows on the scene. */}
      <button type="button" className="dm-tile__select" aria-label={`Select ${name}`} aria-pressed={selected} onClick={() => store.getState().selectObject(object.id)}>
        <ObjectPicture object={object} size={object.kind === 'image' ? 32 : 34} />
      </button>
      {canReplace(object) ? (
        <>
          <span className="dm-tile__hover">
            <button type="button" className="dm-tile__replace" aria-label={`Replace the picture of ${name}`} onClick={replace.open}>
              replace
            </button>
          </span>
          <input ref={replace.input} className="dm-visually-hidden" type="file" accept="image/*" tabIndex={-1} aria-label={`Choose a new picture for ${name}`} onChange={replace.onFile} />
          <span role="status" className="dm-visually-hidden">
            {replace.message}
          </span>
        </>
      ) : null}
      <button type="button" className="dm-tile__remove" aria-label={`Remove ${name}`} onClick={() => store.getState().removeObject(object.id)}>
        <img src={figma.tileCancel} alt="" />
      </button>
    </li>
  )
}
