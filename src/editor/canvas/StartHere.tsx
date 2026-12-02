import { useRef } from 'react'
import type { ChangeEvent, CSSProperties } from 'react'
import { newImageObject, newShapeObject, newTextObject } from '../../store/objectEdits'
import { useEditorStoreApi } from '../../store/StoreContext'
import { addNewObject } from '../AddButtons'
import { useImageLibrary } from '../imageLibrary'
import { IMAGE_TYPES, WRONG_FILE, fileProblem } from '../panels/AddTiles'

/**
 * A blank scene says how to start (James, 2026-12-02; Figma 523:9626): draw a path, or add an image, text or shape, which
 * lands free in the middle. It goes away once anything is in the scene.
 */
export function StartHere({ style }: { style: CSSProperties }) {
  const store = useEditorStoreApi()
  const library = useImageLibrary()
  const input = useRef<HTMLInputElement>(null)
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const problem = fileProblem(file)
    if (problem) {
      store.getState().showToast('error', problem)
      return
    }
    try {
      const imageId = await library.addFile(file)
      const entry = library.store.get(imageId)
      addNewObject(store, (pathId, id) => newImageObject(store.getState().document, pathId, id, { imageId, width: entry?.width ?? 1, height: entry?.height ?? 1, fileName: file.name }))
    } catch {
      store.getState().showToast('error', WRONG_FILE)
    }
  }
  return (
    <div className="dm-starthere" style={style} onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <p className="dm-starthere__title">Add something to animate</p>
      <button type="button" className="dm-starthere__btn dm-starthere__btn--main" onClick={() => store.getState().setTool('freehand')}>
        Draw a path
      </button>
      <div className="dm-starthere__row">
        <input ref={input} className="dm-visually-hidden" type="file" accept={IMAGE_TYPES.join(',')} tabIndex={-1} aria-label="Choose a picture to start with" onChange={onFile} />
        <button type="button" className="dm-starthere__btn" onClick={() => input.current?.click()}>
          Image
        </button>
        <button type="button" className="dm-starthere__btn" onClick={() => addNewObject(store, (pathId, id) => newTextObject(pathId, id, store.getState().document.background))}>
          Text
        </button>
        <button type="button" className="dm-starthere__btn" onClick={() => addNewObject(store, (pathId, id) => newShapeObject(store.getState().document, pathId, id))}>
          Shape
        </button>
      </div>
    </div>
  )
}
