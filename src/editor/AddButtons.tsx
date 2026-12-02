import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import type { MotionObject } from '../render/scene'
import { canAddObject, clampObject, freeObjectId, newImageObject, newShapeObject, newTextObject } from '../store/objectEdits'
import { useEditorStoreApi } from '../store/StoreContext'
import type { EditorStore } from '../store/editorStore'
import { Tooltip } from '../ui/Tooltip'
import { useImageLibrary } from './imageLibrary'
import { addOnTheSpotAt } from './objectActions'
import { nextShapeName } from './objectLabel'
import { IMAGE_TYPES, WRONG_FILE, fileProblem } from './panels/AddTiles'
import { SHAPES } from './panels/ShapeCard'
import { TOAST_PUT_ON_PATH, needsPathHint } from './pathHint'

type Api = { getState: () => EditorStore }

/** The path a new object joins: the one selected (not one made for an object on the spot) if it has room; otherwise none. */
function targetPath(api: Api): string | null {
  const s = api.getState()
  const path = s.selectedObjectId === null && s.selectedPathIds.length <= 1 ? s.document.paths.find((p) => p.id === s.selectedPathId) : undefined
  return path && !path.spot && canAddObject(s.document, path.id) ? path.id : null
}

/**
 * Adds a new object (James, 2026-12-02; Figma 525:9269): onto the selected path, or free in the middle of the scene when no
 * path is selected. One undo step; the new object is selected.
 */
export function addNewObject(api: Api, make: (pathId: string, id: string) => MotionObject): void {
  const s = api.getState()
  const pathId = targetPath(api)
  const object = make(pathId ?? '', freeObjectId(s.document))
  if (pathId) {
    s.addObject(object)
    return
  }
  addOnTheSpotAt(api, clampObject(object), { x: s.document.width / 2, y: s.document.height / 2 })
  if (needsPathHint()) api.getState().showToast('hint', TOAST_PUT_ON_PATH)
}

const ICON = { stroke: '#000', strokeWidth: 18, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

function ImageIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 256 256" aria-hidden="true" focusable="false">
      <rect x="32" y="48" width="192" height="160" rx="16" {...ICON} />
      <circle cx="96" cy="100" r="14" fill="#000" />
      <path d="M32 176l52-52 44 44 32-32 64 64" {...ICON} />
    </svg>
  )
}
function TextIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 256 256" aria-hidden="true" focusable="false">
      <path d="M56 56h144M128 56v152M96 208h64" {...ICON} strokeWidth={20} />
    </svg>
  )
}
function ShapeIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 256 256" aria-hidden="true" focusable="false">
      <circle cx="92" cy="92" r="52" {...ICON} />
      <rect x="120" y="120" width="104" height="104" rx="12" fill="#000" />
    </svg>
  )
}

function AddButton({ label, onClick, expanded, children }: { label: string; onClick: () => void; expanded?: boolean; children: React.ReactNode }) {
  const id = `dm-tip-add-${label.toLowerCase().replace(/\s+/g, '-')}`
  return (
    <span className="dm-topbar__slot">
      <button
        type="button"
        className="dm-round-button dm-hit"
        aria-label={label}
        aria-describedby={id}
        aria-haspopup={expanded === undefined ? undefined : 'menu'}
        aria-expanded={expanded}
        onClick={onClick}
      >
        {children}
      </button>
      {expanded ? null : <Tooltip className="dm-topbar__tip" id={id} text={label} />}
    </span>
  )
}

/** Image, Text and Shape in the top bar (Figma 525:9269): the cream buttons of Undo and Redo; Shape opens the four shapes. */
export function AddButtons() {
  const store = useEditorStoreApi()
  const library = useImageLibrary()
  const input = useRef<HTMLInputElement>(null)
  const [shapes, setShapes] = useState(false)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!shapes) return
    menu.current?.querySelector<HTMLButtonElement>('button')?.focus()
    const away = (e: PointerEvent) => {
      if (!menu.current?.parentElement?.contains(e.target as Node)) setShapes(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShapes(false)
    }
    window.addEventListener('pointerdown', away, true)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', away, true)
      window.removeEventListener('keydown', key)
    }
  }, [shapes])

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
    <div className="dm-topbar__actions" role="group" aria-label="Add" data-tour="add">
      <input ref={input} className="dm-visually-hidden" type="file" accept={IMAGE_TYPES.join(',')} tabIndex={-1} aria-label="Choose a picture to add to the scene" onChange={onFile} />
      <AddButton label="Add image" onClick={() => input.current?.click()}>
        <ImageIcon />
      </AddButton>
      <AddButton label="Add text" onClick={() => addNewObject(store, (pathId, id) => newTextObject(pathId, id, store.getState().document.background))}>
        <TextIcon />
      </AddButton>
      <span className="dm-topbar__slot">
        <AddButton label="Add shape" expanded={shapes} onClick={() => setShapes((o) => !o)}>
          <ShapeIcon />
        </AddButton>
        {shapes ? (
          <div ref={menu} className="dm-shapemenu" role="menu" aria-label="Shapes">
            {SHAPES.map((shape) => (
              <button
                key={shape.kind}
                type="button"
                role="menuitem"
                className="dm-round-button"
                aria-label={shape.name}
                title={shape.name}
                onClick={() => {
                  setShapes(false)
                  addNewObject(store, (pathId, id) => {
                    const scene = store.getState().document
                    const square = newShapeObject(scene, pathId, id)
                    return square.kind === 'shape' ? { ...square, shape: shape.kind, name: nextShapeName(scene.objects, shape.kind) } : square
                  })
                }}
              >
                <img src={shape.icon} alt="" width={22} height={22} className="dm-shapemenu__icon" />
              </button>
            ))}
          </div>
        ) : null}
      </span>
    </div>
  )
}
