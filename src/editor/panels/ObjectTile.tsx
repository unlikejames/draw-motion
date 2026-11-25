import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import type { MotionObject } from '../../render/scene'
import { replaceObjectImage } from '../../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { figma } from '../figma'
import { useImageLibrary } from '../imageLibrary'
import { nameFromFileName, objectLabel } from '../objectLabel'
import { ObjectPicture } from './ObjectPicture'

/**
 * Only a picture can be replaced by choosing a file. A shape or a word has no picture to swap (changing its colour or
 * text belongs to the object's own card, which comes later), so those tiles show no overlay.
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
  const library = useImageLibrary()
  const input = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')
  const selected = useEditor((s) => s.selectedObjectId === object.id)

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // the same file can be chosen again later
    if (!file) return
    try {
      const imageId = await library.addFile(file)
      store.getState().edit(replaceObjectImage(object.id, imageId, nameFromFileName(file.name)))
      setMessage(`${name} now has your new picture.`)
    } catch {
      setMessage('That file is not a picture. Please choose a PNG, JPG, GIF or WebP file.')
    }
  }

  return (
    <li className={selected ? 'dm-tile dm-tile--selected' : 'dm-tile'} aria-label={name}>
      {/* The whole tile selects the object (R4.1); its box shows on the scene. */}
      <button type="button" className="dm-tile__select" aria-label={`Select ${name}`} aria-pressed={selected} onClick={() => store.getState().selectObject(object.id)}>
        <ObjectPicture object={object} size={object.kind === 'image' ? 32 : 34} />
      </button>
      {canReplace(object) ? (
        <>
          <span className="dm-tile__hover">
            <button type="button" className="dm-tile__replace" aria-label={`Replace the picture of ${name}`} onClick={() => input.current?.click()}>
              replace
            </button>
          </span>
          <input ref={input} className="dm-visually-hidden" type="file" accept="image/*" tabIndex={-1} aria-label={`Choose a new picture for ${name}`} onChange={onFile} />
          <span role="status" className="dm-visually-hidden">
            {message}
          </span>
        </>
      ) : null}
      <button type="button" className="dm-tile__remove" aria-label={`Remove ${name}`} onClick={() => store.getState().removeObject(object.id)}>
        <img src={figma.tileCancel} alt="" />
      </button>
    </li>
  )
}
