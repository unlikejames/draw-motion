import { useRef, useState } from 'react'
import type { ChangeEvent, RefObject } from 'react'
import { replaceObjectImage } from '../../store/documentEdits'
import { useEditorStoreApi } from '../../store/StoreContext'
import { useImageLibrary } from '../imageLibrary'
import { nameFromFileName } from '../objectLabel'

export const NOT_A_PICTURE = 'That file is not a picture. Please choose a PNG, JPG, GIF or WebP file.'

/**
 * Swapping a picture for another file the user picks (the tile's "replace" and the Image card's "Replace Image"): same place
 * in the train, same settings, one undo step, renamed after the new file. Nothing is uploaded.
 */
export function useReplacePicture(objectId: string, name: string): {
  input: RefObject<HTMLInputElement>
  message: string
  open: () => void
  onFile: (e: ChangeEvent<HTMLInputElement>) => Promise<void>
} {
  const store = useEditorStoreApi()
  const library = useImageLibrary()
  const input = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // the same file can be chosen again later
    if (!file) return
    try {
      const imageId = await library.addFile(file)
      store.getState().edit(replaceObjectImage(objectId, imageId, nameFromFileName(file.name)))
      setMessage(`${name} now has your new picture.`)
    } catch {
      setMessage(NOT_A_PICTURE)
    }
  }
  return { input, message, open: () => input.current?.click(), onFile }
}
