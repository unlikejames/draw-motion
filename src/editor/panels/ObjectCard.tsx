import { useState } from 'react'
import type { ReactNode } from 'react'
import type { MotionObject } from '../../render/scene'
import { ShapeCard } from './ShapeCard'
import { TextCard } from './TextCard'
import { pathName } from '../../store/documentEdits'
import { updateObject } from '../../store/objectEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import backIcon from '../assets/figma/card-back.svg'
import switchOn from '../assets/figma/card-switch-on.svg'
import trashIcon from '../assets/figma/card-trash.svg'
import { figma } from '../figma'
import { objectLabel, objectNames } from '../objectLabel'
import { TimingSections, WhileItMoves } from './LookSections'
import { useReplacePicture } from './useReplacePicture'

/** The longest object name. */
export const MAX_OBJECT_NAME = 40

/** "‹ Path n" (Figma 269:2547), 8 px above the card: back to the path's panel (R13.5). */
function BackToPath({ pathId }: { pathId: string }) {
  const store = useEditorStoreApi()
  const label = useEditor((s) => {
    const index = s.document.paths.findIndex((p) => p.id === pathId)
    const path = s.document.paths[index]
    return path ? pathName(path, index) : ''
  })
  return (
    <button type="button" className="dm-backbtn" aria-label={`Back to ${label}`} onClick={() => store.getState().selectObject(null)}>
      <img src={backIcon} alt="" width={16} height={16} />
      {label}
    </button>
  )
}

/** The card's title: the object's name; double-click or F2 renames it (R14.4). Enter or leaving keeps, Escape cancels; empty goes back to the automatic name. */
function ObjectTitle({ object, name }: { object: MotionObject; name: string }) {
  const store = useEditorStoreApi()
  const [renaming, setRenaming] = useState(false)
  const finish = (value: string | null) => {
    setRenaming(false)
    if (value === null) return
    const clean = value.replace(/\s+/g, ' ').trim().slice(0, MAX_OBJECT_NAME)
    store.getState().edit(updateObject(object.id, { name: clean === '' ? undefined : clean }))
  }
  if (renaming) {
    return (
      <input
        className="dm-objcard__rename"
        aria-label={`New name for ${name}`}
        defaultValue={name}
        maxLength={MAX_OBJECT_NAME}
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        onBlur={(e) => finish(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            finish(null)
          }
        }}
      />
    )
  }
  return (
    <h2
      id="dm-objcard-title"
      className="dm-objcard__title"
      tabIndex={0}
      aria-description="Double-click or press F2 to rename"
      onDoubleClick={() => setRenaming(true)}
      onKeyDown={(e) => {
        if (e.key === 'F2') {
          e.preventDefault()
          setRenaming(true)
        }
      }}
    >
      {name}
    </h2>
  )
}

/** "Turn with the path" (Figma 269:2552): on turns the object along the path; off keeps it upright (R4.5). One undo step. */
export function TurnWithPath({ object, hint = true }: { object: MotionObject; hint?: boolean }) {
  const store = useEditorStoreApi()
  const pathFacing = useEditor((s) => s.document.paths.find((p) => p.id === object.pathId)?.motion.faceDirection ?? true)
  const on = object.faceDirection ?? pathFacing
  return (
    <div className="dm-objcard__switch">
      <span className="dm-switch-row__text">
        <span id="dm-turn-label" className="dm-objcard__switch-label">
          Turn with the path
        </span>
        {hint ? (
          <span id="dm-turn-hint" className="dm-objcard__switch-hint">
            Faces the way it moves
          </span>
        ) : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby="dm-turn-label"
        aria-describedby={hint ? "dm-turn-hint" : undefined}
        className="dm-switch dm-objcard__toggle"
        onClick={() => store.getState().edit(updateObject(object.id, { faceDirection: !on }))}
      >
        <img src={on ? switchOn : figma.motion.switchOff} alt="" width={40} height={24} />
      </button>
    </div>
  )
}

/**
 * An object card (Figma 272:2511-272:2513): the drawer, the card with the name and `children`, Turn with the path, and Remove
 * from path under it.
 */
export function CardShell({ object, name, children, manual = false }: { object: MotionObject; name: string; children: ReactNode; manual?: boolean }) {
  const store = useEditorStoreApi()
  const remove = (
    <button type="button" className="dm-objcard__remove" onClick={() => store.getState().removeObject(object.id)}>
      {manual ? null : <img src={trashIcon} alt="" width={24} height={24} />}
      Remove from path
    </button>
  )
  return (
    <section className={manual ? 'dm-objcard dm-objcard--manual' : 'dm-objcard'} aria-labelledby="dm-objcard-title">
      <div className="dm-objcard__body">
        <div className="dm-objcard__head">
          <ObjectTitle object={object} name={name} />
        </div>
        <div className="dm-objcard__content">
          {children}
          {manual ? null : <TurnWithPath object={object} />}
        </div>
        {manual ? remove : null}
      </div>
      {manual ? null : <div className="dm-objcard__foot">{remove}</div>}
    </section>
  )
}

/** The Image card (Figma "AFTER · Image" 272:2511): name, Replace Image, Turn with the path, then Remove from path. */
function ImageCard({ object, name }: { object: MotionObject; name: string }) {
  const replace = useReplacePicture(object.id, name)
  return (
    <CardShell object={object} name={name} manual>
      <button type="button" className="dm-objcard__replace" onClick={replace.open}>
        Replace image
      </button>
      <TurnWithPath object={object} hint={false} />
      <input ref={replace.input} className="dm-visually-hidden" type="file" accept="image/*" tabIndex={-1} aria-label={`Choose a new picture for ${name}`} onChange={replace.onFile} />
      <span role="status" className="dm-visually-hidden">
        {replace.message}
      </span>
      <TimingSections object={object} />
      <WhileItMoves object={object} />
    </CardShell>
  )
}

/** The right column with an object selected (R13.5): the "‹ Path n" button, then the object's card. */
export function ObjectPanel({ objectId }: { objectId: string }) {
  const object = useEditor((s) => s.document.objects.find((o) => o.id === objectId))
  const objects = useEditor((s) => s.document.objects)
  if (!object) return null
  const name = objectNames(objects).get(object.id) ?? objectLabel(object)
  return (
    <div className="dm-objpanel">
      <BackToPath pathId={object.pathId} />
      {object.kind === 'image' ? <ImageCard object={object} name={name} /> : null}
      {object.kind === 'shape' ? <ShapeCard object={object} name={name} /> : null}
      {object.kind === 'text' ? <TextCard object={object} name={name} /> : null}
    </div>
  )
}

/** True when the object has its own card (all three kinds since task 9). */
export function hasCard(object: MotionObject | undefined): boolean {
  return object !== undefined
}
