import type { MotionObject } from '../../render/scene'
import { useEditorStoreApi } from '../../store/StoreContext'
import { figma } from '../figma'
import { objectLabel } from '../objectLabel'
import { ObjectPicture } from './ObjectPicture'

/**
 * One added object in the Path panel's Objects grid (Figma 262:3972). A click anywhere on the tile selects the object: its
 * box shows on the scene and its card opens (James, 2026-11-25). There is no "replace" overlay any more: a picture is
 * replaced with "Replace Image" in its Image card. The x removes the object.
 */
export function ObjectTile({ object, name = objectLabel(object) }: { object: MotionObject; name?: string }) {
  const store = useEditorStoreApi()
  return (
    <li className="dm-tile" aria-label={name}>
      <button type="button" className="dm-tile__select" aria-label={`Select ${name}`} onClick={() => store.getState().selectObject(object.id)}>
        <ObjectPicture object={object} size={object.kind === 'image' ? 32 : 34} />
      </button>
      <button type="button" className="dm-tile__remove" aria-label={`Remove ${name}`} onClick={() => store.getState().removeObject(object.id)}>
        <img src={figma.tileCancel} alt="" />
      </button>
    </li>
  )
}
