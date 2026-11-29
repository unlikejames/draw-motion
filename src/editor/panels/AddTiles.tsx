import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { canAddObject, freeObjectId, newImageObject, newShapeObject, newTextObject } from '../../store/objectEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { figma } from '../figma'
import { useImageLibrary } from '../imageLibrary'

/** The picture kinds the Image tile takes (R3.2), and the largest file. */
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'] as const
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024
export const FULL_TIP = 'A path holds up to 12 objects'
export const WRONG_FILE = 'That file is not a picture. Please choose a PNG, JPG, WebP or SVG file.'
export const TOO_BIG = 'That picture is too big. Please choose one under 20 MB.'

/** Why this file cannot be added, or null when it can. */
export function fileProblem(file: { type: string; size: number }): string | null {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return WRONG_FILE
  if (file.size > MAX_IMAGE_BYTES) return TOO_BIG
  return null
}

/**
 * The three add tiles of the Objects grid (Figma 262:3972): Image opens the file picker, Shape adds a blue square, Text adds
 * the word "Text". Each new object goes to the end of the path's train and is selected, as one undo step. A full path (12)
 * turns them off.
 */
export function AddTiles({ pathId }: { pathId: string }) {
  const store = useEditorStoreApi()
  const library = useImageLibrary()
  const full = useEditor((s) => !canAddObject(s.document, pathId))
  const input = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')

  const addShape = () => {
    const scene = store.getState().document
    store.getState().addObject(newShapeObject(scene, pathId, freeObjectId(scene)))
  }
  const addText = () => store.getState().addObject(newTextObject(pathId, freeObjectId(store.getState().document), store.getState().document.background))
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // the same file can be chosen again later
    if (!file) return
    const problem = fileProblem(file)
    if (problem) {
      store.getState().showToast('error', problem)
      return
    }
    try {
      const imageId = await library.addFile(file)
      const entry = library.store.get(imageId)
      const scene = store.getState().document
      const object = newImageObject(scene, pathId, freeObjectId(scene), { imageId, width: entry?.width ?? 1, height: entry?.height ?? 1, fileName: file.name })
      if (store.getState().addObject(object)) setMessage(`Added ${object.name ?? 'your picture'}.`)
    } catch {
      store.getState().showToast('error', WRONG_FILE)
    }
  }

  const tiles = [
    { label: 'Image', icon: figma.plus.image, onClick: () => input.current?.click() },
    { label: 'Shape', icon: figma.plus.shape, onClick: addShape },
    { label: 'Text', icon: figma.plus.text, onClick: addText },
  ]
  return (
    <>
      {tiles.map((add) => (
        <li key={add.label} className="dm-tray__slot">
          {add.label === 'Image' ? (
            <>
              <input ref={input} className="dm-visually-hidden" type="file" accept={IMAGE_TYPES.join(',')} tabIndex={-1} aria-label="Choose a picture to add" onChange={onFile} />
              <span role="status" className="dm-visually-hidden">
                {message}
              </span>
            </>
          ) : null}
          <button
            type="button"
            className="dm-tile dm-tile--add"
            data-tour={add.label === 'Image' ? 'image' : undefined}
            aria-disabled={full ? 'true' : undefined}
            title={full ? FULL_TIP : undefined}
            onClick={full ? undefined : add.onClick}
          >
            <img src={add.icon} alt="" width={24} height={24} />
            {add.label}
          </button>
        </li>
      ))}
    </>
  )
}
