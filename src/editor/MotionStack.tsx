import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { KeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import type { MotionObject } from '../render/scene'
import { MAX_PATH_NAME, gapForPointer, movePath, pathName, pathNumberIndex, renamePath, targetIndexForGap } from '../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../store/StoreContext'
import { figma } from './figma'
import { PathPreviewIcon } from './PathPreviewIcon'
import dragDots from './assets/figma/drag-dots-muted.svg'
import { ObjectPicture } from './panels/ObjectPicture'
import { objectLabel, objectNames } from './objectLabel'
import { moveInTrain, updateObject } from '../store/objectEdits'
import { onScreenRange, sceneSeconds } from '../store/lookEdits'
import { getPlayhead, seekTo, subscribePlayhead } from './playhead'
import { showMomentFor } from './showMoment'

/** One row of either list: what it shows and what it does. */
export interface StackItem {
  /** The row's own id (a path's or an object's). */
  id: string
  /** The path it moves with in the layer order. */
  pathId: string
  name: string
  picture: (state: { selected: boolean; hidden: boolean }) => ReactNode
  selected: boolean
  hidden: boolean
  eyeLabel: { hide: string; show: string }
  onSelect: (additive: boolean) => void
  onToggleEye: () => void
  onRename: (name: string) => void
  /** Layers only: when the object is on screen, in seconds, and the scene's length (the thin bar under its name). */
  onScreen?: { start: number; end: number; length: number }
}

interface RowProps {
  item: StackItem
  number: number
  count: number
  dragging: boolean
  /** How far the row slides (list units) to open the slot for a dragged row. */
  slide?: number
  onGrab: (event: ReactMouseEvent) => void
  onKeyMove: (step: -1 | 1) => void
}

/**
 * One row in the Paths or Layers list (Figma 271:2637, 527:9502): the drag dots, a small picture and the name, and the eye.
 * The dots and the eye show on hover or keyboard focus; a hidden row keeps its closed eye showing. Double-click the name
 * (or press F2) to rename it: Enter or leaving the field keeps the name, Escape cancels.
 */
export function MotionRow({ item, number, count, dragging, slide = 0, onGrab, onKeyMove }: RowProps) {
  const { name, selected, hidden } = item
  const [renaming, setRenaming] = useState(false)
  const onHandleKey = (e: KeyboardEvent) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    onKeyMove(e.key === 'ArrowUp' ? -1 : 1)
  }
  const finish = (value: string | null) => {
    setRenaming(false)
    if (value !== null) item.onRename(value)
  }
  return (
    <li
      className={['dm-row', item.onScreen ? 'dm-row--timed' : '', selected ? 'dm-row--selected' : '', hidden ? 'dm-row--hidden' : '', dragging ? 'dm-row--dragging' : ''].filter(Boolean).join(' ')}
      data-path-id={item.pathId}
      data-row-id={item.id}
      style={slide ? { transform: `translateY(${slide}px)` } : undefined}
    >
      <button
        type="button"
        className="dm-handle"
        aria-label={`Move ${name} (place ${number} of ${count}). Hold Alt or Option and press the up or down arrow to move it.`}
        onMouseDown={onGrab}
        onKeyDown={onHandleKey}
      >
        <img src={dragDots} alt="" width={6} height={14} />
      </button>
      {renaming ? (
        <span className="dm-row__select dm-row__select--renaming">
          {item.picture({ selected, hidden })}
          <input
            className="dm-row__rename"
            aria-label={`New name for ${name}`}
            defaultValue={name}
            maxLength={MAX_PATH_NAME}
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
        </span>
      ) : (
        <button
          type="button"
          className="dm-row__select"
          aria-label={name}
          aria-current={selected ? 'true' : undefined}
          aria-description="Double-click or press F2 to rename"
          onClick={(e) => item.onSelect(e.shiftKey)}
          onDoubleClick={() => setRenaming(true)}
          onKeyDown={(e) => {
            if (e.key === 'F2') {
              e.preventDefault()
              setRenaming(true)
            }
          }}
        >
          {item.picture({ selected, hidden })}
          <span className="dm-row__text">
            <span className="dm-row__name">{name}</span>
            {item.onScreen ? <ShowsBar {...item.onScreen} /> : null}
          </span>
        </button>
      )}
      <button type="button" className="dm-eye" aria-label={hidden ? item.eyeLabel.show : item.eyeLabel.hide} aria-pressed={hidden} onClick={item.onToggleEye}>
        <img src={hidden ? figma.eye.closedMuted : figma.eye.openMuted} alt="" width={20} height={20} />
      </button>
    </li>
  )
}

const secs = (s: number) => `${(Math.round(s * 10) / 10).toFixed(1)} s`

/**
 * Under a layer's name (James, 2026-12-04): a thin bar of the whole scene with the part when this object is on screen, and a tick
 * at the moment the preview is showing (it follows the CSS variable --dm-now set on the list). Read-only: times are set in the card.
 */
export function ShowsBar({ start, end, length }: { start: number; end: number; length: number }) {
  const l = length > 0 ? length : 1
  const left = Math.min(1, Math.max(0, start / l))
  const right = Math.min(1, Math.max(left, end / l))
  return (
    <span className="dm-shows" title={`On screen ${secs(start)} – ${secs(end)}`} aria-label={`On screen ${secs(start)} to ${secs(end)}`}>
      <span className="dm-shows__bar" style={{ left: `${left * 100}%`, width: `${(right - left) * 100}%` }} />
      <span className="dm-shows__now" aria-hidden="true" />
    </span>
  )
}

/** Keeps --dm-now (0 to 1, how far the scene has played) on an element, without a React render each frame. */
function useNowVariable(ref: { current: HTMLElement | null }, lengthMs: number) {
  useEffect(() => {
    const set = () => {
      const el = ref.current
      if (!el) return
      const t = getPlayhead()
      const share = lengthMs > 0 ? (((t % lengthMs) + lengthMs) % lengthMs) / lengthMs : 0
      el.style.setProperty('--dm-now', share.toFixed(4))
    }
    set()
    return subscribePlayhead(set)
  }, [ref, lengthMs])
}

/** The card shown when the scene has no paths yet (Figma 273:5764). */
function EmptyStack({ layers = false }: { layers?: boolean }) {
  return (
    <div className="dm-empty-wrap">
      <div className="dm-empty" style={{ backgroundImage: `url(${figma.emptyPathsBg})` }}>
        <img className="dm-empty__sticker" src={figma.spookySticker} alt="" width={82} height={82} />
        <strong className="dm-empty__title">{layers ? 'Nothing here yet' : 'No paths yet'}</strong>
        <p className="dm-empty__text">{layers ? 'Add an image, text or shape from the top bar.' : 'Pick “Draw a path”, then drag across the scene. Your paths will show up here.'}</p>
      </div>
    </div>
  )
}

/** How long the row takes to settle into its slot after it is let go (James, 2026-11-24). */
export const SETTLE_MS = 180
/** The lifted row: a little bigger and tilted, like a card picked up (measured on the prototype). */
export const LIFT_SCALE = 1.04
export const LIFT_TILT_DEG = -2

interface Box {
  left: number
  top: number
  width: number
  height: number
}

interface Drag {
  id: string
  from: number
  /** The gap the row would drop into: 0 is above the first row, n is below the last. */
  gap: number
  /** The rows' boxes on screen when the drag began. Rows slide during the drag, so the maths uses these. */
  rects: Box[]
  /** Distance between two rows in the list's own units (what a slide moves by). */
  pitch: number
  /** Where the pointer holds the row, from the row's top left. */
  grab: { x: number; y: number }
  /** The floating copy's top left on screen. */
  at: { x: number; y: number }
}

/** The floating copy after the row is let go: it eases into `at` while the tilt, scale and shadow go away. */
interface Settle {
  id: string
  at: { x: number; y: number }
  width: number
  height: number
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * How far each row slides while row `from` is dragged towards `to`, in rows: the rows in between move one place to open
 * a slot, and the dragged row's own (empty) place moves to the slot.
 */
export function slideFor(index: number, from: number, to: number): number {
  if (index === from) return to - from
  if (from < to && index > from && index <= to) return -1
  if (to < from && index >= to && index < from) return 1
  return 0
}

/** The floating copy of a row: drawn above everything at the pointer, lifted (scale and tilt), with a deep shadow. */
function LiftedRow({ item, box, lifted, settling }: { item: StackItem; box: Box; lifted: boolean; settling: boolean }) {
  const { name, selected, hidden } = item
  const transform = lifted ? `scale(${LIFT_SCALE}) rotate(${LIFT_TILT_DEG}deg)` : 'none'
  const root = (typeof document !== 'undefined' && document.querySelector('.dm-editor')) || document.body
  return createPortal(
    <div
      className={['dm-lifted', lifted ? 'dm-lifted--up' : '', settling ? 'dm-lifted--settling' : ''].filter(Boolean).join(' ')}
      data-testid="lifted-row"
      aria-hidden="true"
      style={{ left: box.left, top: box.top, width: box.width, height: box.height, transform }}
    >
      <div className={['dm-row', 'dm-row--lifted', 'dm-lifted__row', selected ? 'dm-row--selected' : '', hidden ? 'dm-row--hidden' : ''].filter(Boolean).join(' ')}>
        <span className="dm-handle">
          <img src={dragDots} alt="" width={6} height={14} />
        </span>
        <span className="dm-row__select">
          {item.picture({ selected, hidden })}
          <span className="dm-row__name">{name}</span>
        </span>
        <span className="dm-eye">
          <img src={hidden ? figma.eye.closedMuted : figma.eye.openMuted} alt="" width={20} height={20} />
        </span>
      </div>
    </div>,
    root,
  )
}

/** The two lists of the left panel (James, 2026-12-02; Figma 529:9269 option A). */
export type StackTab = 'paths' | 'layers'

/**
 * The left panel's list: a segmented switch (Paths | Layers, the chosen side a soft grey pill so indigo stays with the
 * tools and the selection), then the list. Paths: the lines, in layer order. Layers: every object of the scene, the one
 * drawn on top first. Both lists reorder by dragging the dots (or Alt + arrow keys) and hide with the eye.
 */
export function MotionStack() {
  const store = useEditorStoreApi()
  const paths = useEditor((s) => s.document.paths)
  const objects = useEditor((s) => s.document.objects)
  const selectedPathIds = useEditor((s) => s.selectedPathIds)
  const selectedObjectId = useEditor((s) => s.selectedObjectId)
  const hiddenPathIds = useEditor((s) => s.hiddenPathIds)
  const [tab, setTab] = useState<StackTab>('paths')

  // a click on a row brings the scene to a moment when that path's objects (or that object) are on screen (James, 4 Dec)
  const jumpTo = (list: readonly MotionObject[]) => {
    const st = store.getState()
    const ms = showMomentFor(st.document, list, getPlayhead())
    if (ms !== null) seekTo(ms)
  }

  const pathItems: StackItem[] = paths
    .filter((p) => !p.spot)
    .map((path) => ({
      id: path.id,
      pathId: path.id,
      name: pathName(path, pathNumberIndex(paths, path)),
      picture: ({ selected, hidden }) => <PathPreviewIcon points={path.points} faded={hidden} selected={selected} />,
      selected: selectedPathIds.includes(path.id),
      hidden: hiddenPathIds.has(path.id),
      eyeLabel: { hide: 'Hide path', show: 'Show path' },
      onSelect: (additive) => {
        if (additive) store.getState().toggleSelectPath(path.id)
        else store.getState().selectPath(path.id)
        jumpTo(objects.filter((o) => o.pathId === path.id))
      },
      onToggleEye: () => store.getState().toggleHidden(path.id),
      onRename: (name) => store.getState().edit(renamePath(path.id, name)),
    }))

  const names = objectNames(objects)
  // the first row draws on top: paths in order, and on a path the later objects draw over the earlier ones
  const layerObjects = paths.flatMap((p) => objects.filter((o) => o.pathId === p.id).reverse())
  const scene = useEditor((s) => s.document)
  const length = sceneSeconds(scene)
  const stackRef = useRef<HTMLElement>(null)
  useNowVariable(stackRef, length * 1000)
  const layerItems: StackItem[] = layerObjects.map((object) => ({
    id: object.id,
    pathId: object.pathId,
    name: names.get(object.id) ?? objectLabel(object),
    picture: ({ hidden }) => (
      <span className={hidden ? 'dm-layer-pic dm-layer-pic--faded' : 'dm-layer-pic'}>
        <ObjectPicture object={object} size={32} />
      </span>
    ),
    selected: selectedObjectId === object.id,
    hidden: hiddenPathIds.has(object.pathId),
    eyeLabel: { hide: 'Hide', show: 'Show' },
    onSelect: () => {
      store.getState().selectObject(object.id)
      jumpTo([object])
    },
    onToggleEye: () => store.getState().toggleHidden(object.pathId),
    onScreen: { ...onScreenRange(object.look, length), length },
    onRename: (name) => {
      const clean = name.trim().slice(0, MAX_PATH_NAME)
      if (clean) store.getState().edit(updateObject(object.id, { name: clean }))
    },
  }))

  const items = tab === 'paths' ? pathItems : layerItems
  // a row moves to another row's place: its path takes that row's path's place, or on the same path the object moves in the train
  const moveItem = (from: number, to: number) => {
    const item = items[from]
    const target = items[to]
    if (!item || !target || from === to) return
    if (tab === 'layers' && item.pathId === target.pathId) {
      store.getState().edit(moveInTrain(item.id, target.id, to < from))
      return
    }
    const index = store.getState().document.paths.findIndex((p) => p.id === target.pathId)
    if (index >= 0) store.getState().edit(movePath(item.pathId, index))
  }

  return (
    <section ref={stackRef} className="dm-stack" aria-label={tab === 'paths' ? 'Paths' : 'Layers'}>
      <div className="dm-stack__head">
        <div className="dm-stackswitch" role="tablist" aria-label="Show">
          {(['paths', 'layers'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              className={tab === t ? 'dm-stackswitch__tab dm-stackswitch__tab--on' : 'dm-stackswitch__tab'}
              onClick={() => setTab(t)}
            >
              {t === 'paths' ? 'Paths' : 'Layers'}
            </button>
          ))}
        </div>
      </div>
      {items.length === 0 ? <EmptyStack layers={tab === 'layers'} /> : <SortableList key={tab} items={items} onMove={moveItem} />}
    </section>
  )
}

/** A list whose rows reorder by dragging their dots: the copy follows the pointer, the other rows slide to open a slot. */
function SortableList({ items, onMove }: { items: StackItem[]; onMove: (from: number, to: number) => void }) {
  const listRef = useRef<HTMLUListElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [settle, setSettle] = useState<Settle | null>(null)
  const [announcement, setAnnouncement] = useState('')

  const rowElements = () => Array.from(listRef.current?.children ?? []).filter((el): el is HTMLElement => el.tagName === 'LI')

  // While a row is being dragged, the copy follows the pointer and the other rows slide. Drop on release, cancel with Esc.
  useEffect(() => {
    if (!drag) return
    const onMove = (e: MouseEvent) => {
      const gap = gapForPointer(e.clientY, drag.rects)
      setDrag((d) => (d ? { ...d, gap, at: { x: e.clientX - d.grab.x, y: e.clientY - d.grab.y } } : d))
    }
    const onUp = () => {
      const to = targetIndexForGap(drag.from, drag.gap)
      setDrag(null)
      // The order changes the moment the row lands (the canvas draws in the new order at once); the copy then settles.
      if (to !== drag.from) {
        onMoveRef.current(drag.from, to)
        setAnnouncement(`Moved to place ${to + 1} of ${items.length}`)
      }
      const slot = drag.rects[to] ?? drag.rects[drag.from]
      if (slot && !prefersReducedMotion()) setSettle({ id: drag.id, at: { x: drag.rects[drag.from]?.left ?? slot.left, y: slot.top }, width: slot.width, height: slot.height })
    }
    const onKey = (e: KeyboardEvent | globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setDrag(null)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      window.removeEventListener('keydown', onKey)
    }
    // the drag object carries everything the handlers need
  }, [drag, items.length])
  const onMoveRef = useRef(onMove)
  onMoveRef.current = onMove

  // The settle ends after SETTLE_MS: the copy goes and the real row shows in its new place.
  useEffect(() => {
    if (!settle) return
    const timer = window.setTimeout(() => setSettle(null), SETTLE_MS + 20)
    return () => window.clearTimeout(timer)
  }, [settle])

  const grab = (item: StackItem, index: number, e: ReactMouseEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    item.onSelect(false) // the dragged row stays selected
    setSettle(null)
    const elements = rowElements()
    const rects = elements.map((el) => {
      const r = el.getBoundingClientRect()
      return { left: r.left, top: r.top, width: r.width, height: r.height }
    })
    const own = rects[index] ?? { left: 0, top: 0, width: 0, height: 0 }
    // the slide is a transform inside the (scaled) panel, so it uses the list's own units
    const second = elements[1]
    const first = elements[0]
    const pitch = second && first ? second.offsetTop - first.offsetTop : 0
    const fallbackPitch = rects[1] && rects[0] ? rects[1].top - rects[0].top : own.height
    setDrag({
      id: item.id,
      from: index,
      gap: gapForPointer(e.clientY, rects),
      rects,
      pitch: pitch > 0 ? pitch : fallbackPitch,
      grab: { x: e.clientX - own.left, y: e.clientY - own.top },
      at: { x: own.left, y: own.top },
    })
  }

  const keyMove = (item: StackItem, index: number, step: -1 | 1) => {
    const to = index + step
    if (to < 0 || to >= items.length) return
    item.onSelect(false)
    onMove(index, to)
    setAnnouncement(`Moved to place ${to + 1} of ${items.length}`)
  }

  const to = drag ? targetIndexForGap(drag.from, drag.gap) : 0
  const reduced = prefersReducedMotion()
  const liftedItem = drag ? items.find((p) => p.id === drag.id) : settle ? items.find((p) => p.id === settle.id) : undefined
  const liftedBox: Box | null = drag
    ? { left: drag.at.x, top: drag.at.y, width: drag.rects[drag.from]?.width ?? 0, height: drag.rects[drag.from]?.height ?? 0 }
    : settle
      ? { left: settle.at.x, top: settle.at.y, width: settle.width, height: settle.height }
      : null

  return (
    <>
      <ul className={drag ? 'dm-stack__list dm-stack__list--dragging' : 'dm-stack__list'} ref={listRef}>
        {items.map((item, index) => (
          <MotionRow
            key={item.id}
            item={item}
            number={index + 1}
            count={items.length}
            dragging={drag?.id === item.id || settle?.id === item.id}
            slide={drag ? slideFor(index, drag.from, to) * drag.pitch : 0}
            onGrab={(e) => grab(item, index, e)}
            onKeyMove={(step) => keyMove(item, index, step)}
          />
        ))}
      </ul>
      {liftedItem && liftedBox ? <LiftedRow item={liftedItem} box={liftedBox} lifted={drag !== null && !reduced} settling={settle !== null} /> : null}
      <div role="status" aria-live="polite" className="dm-visually-hidden">
        {announcement}
      </div>
    </>
  )
}
