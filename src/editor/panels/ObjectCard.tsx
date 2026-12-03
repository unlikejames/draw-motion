import { useState } from 'react'
import type { ReactNode } from 'react'
import type { MotionObject } from '../../render/scene'
import { ShapeCard } from './ShapeCard'
import { TextCard } from './TextCard'
import { pathName, pathNumberIndex } from '../../store/documentEdits'
import { updateObject } from '../../store/objectEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import backIcon from '../assets/figma/card-back.svg'
import switchOn from '../assets/figma/card-switch-on.svg'
import trashIcon from '../assets/figma/card-trash.svg'
import { figma } from '../figma'
import { objectLabel, objectNames } from '../objectLabel'
import { TimingSections, WhileItMoves } from './LookSections'
import { useReplacePicture } from './useReplacePicture'
import { ContextMenu } from '../canvas/ContextMenu'
import type { MenuItem } from '../canvas/ContextMenu'
import { pathChoices, putObjectOnPath, ungroupSelection } from '../objectActions'
import { setChildFocus, useChildFocus } from '../groupFocus'
import { updateChild } from '../../store/spotEdits'
import { LoopControls } from './LookSections'
import { Row, Section } from './Controls'
import { ColourRow } from './ColourRow'
import type { GroupChild } from '../../render/scene'
import { firstFillColour } from '../../render/fill'

/** The longest object name. */
export const MAX_OBJECT_NAME = 40

/** True when the object stays on the spot (its path is a one-point path made for it). */
export function useOnTheSpot(object: MotionObject): boolean {
  return useEditor((s) => s.document.paths.find((p) => p.id === object.pathId)?.spot === true)
}

/**
 * "‹ Path n" (Figma 269:2547), 8 px above the card: back to the path's panel (R13.5). An object on the spot has no path, so it
 * reads "‹ Scene n" and goes back to the Scene card (Figma 510:9269).
 */
function BackToPath({ pathId }: { pathId: string }) {
  const store = useEditorStoreApi()
  const spot = useEditor((s) => s.document.paths.find((p) => p.id === pathId)?.spot === true)
  const label = useEditor((s) => {
    if (spot) return s.scenes.find((slot) => slot.id === s.currentSceneId)?.name ?? 'Scene'
    const index = s.document.paths.findIndex((p) => p.id === pathId)
    const path = s.document.paths[index]
    return path ? pathName(path, pathNumberIndex(s.document.paths, path)) : ''
  })
  const back = () => (spot ? store.getState().selectPath(null) : store.getState().selectObject(null))
  return (
    <button type="button" className="dm-backbtn" aria-label={`Back to ${label}`} onClick={back}>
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
export function TurnWithPath({ object, hint = false }: { object: MotionObject; hint?: boolean }) {
  const store = useEditorStoreApi()
  const pathFacing = useEditor((s) => s.document.paths.find((p) => p.id === object.pathId)?.motion.faceDirection ?? true)
  const spot = useOnTheSpot(object)
  const on = object.faceDirection ?? pathFacing
  // on the spot there is no path to turn with
  if (spot) return null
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
  const spot = useOnTheSpot(object)
  const remove = (
    <button
      type="button"
      className="dm-objcard__remove"
      onClick={() => {
        store.getState().removeObject(object.id)
        if (spot) store.getState().selectPath(null)
      }}
    >
      {manual ? null : <img src={trashIcon} alt="" width={24} height={24} />}
      {spot ? 'Delete' : 'Remove from path'}
    </button>
  )
  return (
    <section className={manual ? 'dm-objcard dm-objcard--manual' : 'dm-objcard'} aria-labelledby="dm-objcard-title">
      <div className="dm-objcard__body">
        <div className="dm-objcard__head">
          <ObjectTitle object={object} name={name} />
        </div>
        <div className="dm-objcard__content">
          {manual ? null : <PutOnPathButton object={object} />}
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
      <div className="dm-objcard__actions">
        <button type="button" className="dm-objcard__replace" onClick={replace.open}>
          Replace image
        </button>
        <PutOnPathButton object={object} />
      </div>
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

/**
 * "Put on a path" (Figma 510:9269): on the card of an object on the spot, next to its first button. It lists the paths to put
 * it on, like the right-click menu. Not there when the object rides a path or there is no path yet.
 */
export function PutOnPathButton({ object }: { object: MotionObject }) {
  const store = useEditorStoreApi()
  const spot = useOnTheSpot(object)
  const [open, setOpen] = useState(false)
  const choices = pathChoices(store)
  // only the drawn paths (James, 3 Dec): with none yet there is nothing to put it on
  if (!spot || choices.length === 0) return null
  const items: MenuItem[] = [
    ...choices.map((p) => ({ label: p.name, pathPoints: p.points, onSelect: () => putObjectOnPath(store, object.id, p.id) })),
  ]
  return (
    <span className="dm-objcard__putwrap">
      <button type="button" className="dm-objcard__replace" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(true)}>
        Put on a path
      </button>
      {open ? <ContextMenu at={{ x: 0, y: 44 }} items={items} onClose={() => setOpen(false)} /> : null}
    </span>
  )
}

/** A group's card (Figma 510:9269 "Price tag"): Ungroup, then the same timing and motion sections as any object. */
function GroupCard({ object, name }: { object: MotionObject; name: string }) {
  const store = useEditorStoreApi()
  return (
    <CardShell object={object} name={name} manual>
      <div className="dm-objcard__actions">
        <button type="button" className="dm-objcard__replace" onClick={() => ungroupSelection(store, object.id)}>
          Ungroup
        </button>
        <PutOnPathButton object={object} />
      </div>
      <TurnWithPath object={object} hint={false} />
      <TimingSections object={object} />
      <WhileItMoves object={object} />
    </CardShell>
  )
}

/** The right column with an object selected (R13.5): the "‹ Path n" button, then the object's card. */
export function ObjectPanel({ objectId }: { objectId: string }) {
  const object = useEditor((s) => s.document.objects.find((o) => o.id === objectId))
  const objects = useEditor((s) => s.document.objects)
  const focus = useChildFocus()
  if (!object) return null
  const name = objectNames(objects).get(object.id) ?? objectLabel(object)
  const child = object.kind === 'group' && focus?.groupId === object.id ? object.children.find((c) => c.id === focus.childId) : undefined
  if (child) return <ChildCard group={object} groupName={name} child={child} />
  return (
    <div className="dm-objpanel">
      <BackToPath pathId={object.pathId} />
      {object.kind === 'image' ? <ImageCard object={object} name={name} /> : null}
      {object.kind === 'shape' ? <ShapeCard object={object} name={name} /> : null}
      {object.kind === 'text' ? <TextCard object={object} name={name} /> : null}
      {object.kind === 'group' ? <GroupCard object={object} name={name} /> : null}
    </div>
  )
}

/**
 * One object inside a group (James, 2026-12-02; Figma 523:9498): "‹ <group>" goes back to the group; its own colour (and
 * words, for a text) and its own Loop. How it comes in and goes out belongs to the group.
 */
function ChildCard({ group, groupName, child }: { group: MotionObject; groupName: string; child: GroupChild }) {
  const store = useEditorStoreApi()
  const set = (patch: Parameters<typeof updateChild>[2]) => store.getState().edit(updateChild(group.id, child.id, patch))
  const name = child.name ?? objectLabel(child)
  return (
    <div className="dm-objpanel">
      <button type="button" className="dm-backbtn" aria-label={`Back to ${groupName}`} onClick={() => setChildFocus(null)}>
        <img src={backIcon} alt="" width={16} height={16} />
        {groupName}
      </button>
      <section className="dm-objcard dm-objcard--manual" aria-labelledby="dm-childcard-title">
        <div className="dm-objcard__body">
          <div className="dm-objcard__head">
            <h2 id="dm-childcard-title" className="dm-objcard__title">
              {name}
            </h2>
          </div>
          <div className="dm-objcard__content">
            {child.kind === 'text' ? (
              <Row label="Words">
                <input className="dm-childcard__words" aria-label="Words" value={child.text} maxLength={200} onChange={(e) => set({ text: e.target.value })} />
              </Row>
            ) : null}
            {child.kind === 'shape' || child.kind === 'text' ? <ColourRow label="Colour" value={firstFillColour(child.fill)} onPick={(fill) => set({ fill })} /> : null}
            <Section title="Loop">
              <LoopControls object={child} onSet={(spot) => set({ spot })} />
            </Section>
          </div>
        </div>
      </section>
    </div>
  )
}

/** True when the object has its own card (all three kinds since task 9). */
export function hasCard(object: MotionObject | undefined): boolean {
  return object !== undefined
}
