import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { KeyboardEvent, MouseEvent as ReactMouseEvent } from 'react'
import type { Path } from '../engine'
import { gapForPointer, movePath, targetIndexForGap } from '../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../store/StoreContext'
import { figma } from './figma'
import { PathPreviewIcon } from './PathPreviewIcon'

interface RowProps {
  path: Path
  number: number
  count: number
  selected: boolean
  hidden: boolean
  dragging: boolean
  /** How far the row slides (list units) to open the slot for a dragged row. */
  slide?: number
  onSelect: () => void
  onToggleEye: () => void
  onGrab: (event: ReactMouseEvent) => void
  onKeyMove: (step: -1 | 1) => void
}

/** One path in the Motion Stack: grab it by the dots to reorder, select it, or hide and show it with the eye. */
export function MotionRow({ path, number, count, selected, hidden, dragging, slide = 0, onSelect, onToggleEye, onGrab, onKeyMove }: RowProps) {
  const name = `Path ${number}`
  const onHandleKey = (e: KeyboardEvent) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    onKeyMove(e.key === 'ArrowUp' ? -1 : 1)
  }
  return (
    <li
      className={['dm-row', selected ? 'dm-row--selected' : '', dragging ? 'dm-row--dragging' : ''].filter(Boolean).join(' ')}
      data-path-id={path.id}
      style={slide ? { transform: `translateY(${slide}px)` } : undefined}
    >
      <button
        type="button"
        className="dm-handle"
        aria-label={`Move ${name} (place ${number} of ${count}). Hold Alt or Option and press the up or down arrow to move it.`}
        title="Drag to change the order"
        onMouseDown={onGrab}
        onKeyDown={onHandleKey}
      >
        <i />
        <i />
        <i />
        <i />
      </button>
      <button type="button" className="dm-row__select" aria-label={name} aria-current={selected ? 'true' : undefined} onClick={onSelect}>
        <PathPreviewIcon points={path.points} faded={hidden} />
      </button>
      <button
        type="button"
        className="dm-eye"
        aria-label={hidden ? 'Show path' : 'Hide path'}
        aria-pressed={hidden}
        title={hidden ? 'Show path' : 'Hide path'}
        onClick={onToggleEye}
      >
        <img src={hidden ? figma.eye.closed : figma.eye.open} alt="" width={20} height={20} />
      </button>
    </li>
  )
}

/** The empty card shown when the scene has no paths. */
function EmptyStack() {
  return (
    <div className="dm-empty">
      <strong>Um... nothing is moving yet!</strong>
      <p>Draw a motion path, then attach a motion object to create your first motion.</p>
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
function LiftedRow({ path, selected, hidden, box, lifted, settling }: { path: Path; selected: boolean; hidden: boolean; box: Box; lifted: boolean; settling: boolean }) {
  const transform = lifted ? `scale(${LIFT_SCALE}) rotate(${LIFT_TILT_DEG}deg)` : 'none'
  const root = (typeof document !== 'undefined' && document.querySelector('.dm-editor')) || document.body
  return createPortal(
    <div
      className={['dm-lifted', lifted ? 'dm-lifted--up' : '', settling ? 'dm-lifted--settling' : ''].filter(Boolean).join(' ')}
      data-testid="lifted-row"
      aria-hidden="true"
      style={{ left: box.left, top: box.top, width: box.width, height: box.height, transform }}
    >
      <div className={['dm-row', 'dm-lifted__row', selected ? 'dm-row--selected' : ''].filter(Boolean).join(' ')}>
        <span className="dm-handle">
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="dm-row__select">
          <PathPreviewIcon points={path.points} faded={hidden} />
        </span>
        <span className="dm-eye">
          <img src={hidden ? figma.eye.closed : figma.eye.open} alt="" width={20} height={20} />
        </span>
      </div>
    </div>,
    root,
  )
}

/** The Motion Stack: every path of the scene, in layer order (the top row draws on top). */
export function MotionStack() {
  const store = useEditorStoreApi()
  const paths = useEditor((s) => s.document.paths)
  const selectedPathId = useEditor((s) => s.selectedPathId)
  const hiddenPathIds = useEditor((s) => s.hiddenPathIds)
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
        store.getState().edit(movePath(drag.id, to))
        setAnnouncement(`Moved to place ${to + 1} of ${paths.length}`)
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
  }, [drag, paths.length, store])

  // The settle ends after SETTLE_MS: the copy goes and the real row shows in its new place.
  useEffect(() => {
    if (!settle) return
    const timer = window.setTimeout(() => setSettle(null), SETTLE_MS + 20)
    return () => window.clearTimeout(timer)
  }, [settle])

  const grab = (path: Path, index: number, e: ReactMouseEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    store.getState().selectPath(path.id) // the dragged row stays selected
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
      id: path.id,
      from: index,
      gap: gapForPointer(e.clientY, rects),
      rects,
      pitch: pitch > 0 ? pitch : fallbackPitch,
      grab: { x: e.clientX - own.left, y: e.clientY - own.top },
      at: { x: own.left, y: own.top },
    })
  }

  const keyMove = (path: Path, index: number, step: -1 | 1) => {
    const to = index + step
    if (to < 0 || to >= paths.length) return
    store.getState().selectPath(path.id)
    store.getState().edit(movePath(path.id, to))
    setAnnouncement(`Moved to place ${to + 1} of ${paths.length}`)
  }

  const to = drag ? targetIndexForGap(drag.from, drag.gap) : 0
  const reduced = prefersReducedMotion()
  const liftedPath = drag ? paths.find((p) => p.id === drag.id) : settle ? paths.find((p) => p.id === settle.id) : undefined
  const liftedBox: Box | null = drag
    ? { left: drag.at.x, top: drag.at.y, width: drag.rects[drag.from]?.width ?? 0, height: drag.rects[drag.from]?.height ?? 0 }
    : settle
      ? { left: settle.at.x, top: settle.at.y, width: settle.width, height: settle.height }
      : null

  return (
    <section className="dm-stack" aria-labelledby="dm-stack-title">
      <h2 id="dm-stack-title" className="dm-panel__title">
        Motion Stack
      </h2>
      {paths.length === 0 ? (
        <EmptyStack />
      ) : (
        <ul className={drag ? 'dm-stack__list dm-stack__list--dragging' : 'dm-stack__list'} ref={listRef}>
          {paths.map((path, index) => (
            <MotionRow
              key={path.id}
              path={path}
              number={index + 1}
              count={paths.length}
              selected={path.id === selectedPathId}
              hidden={hiddenPathIds.has(path.id)}
              dragging={drag?.id === path.id || settle?.id === path.id}
              slide={drag ? slideFor(index, drag.from, to) * drag.pitch : 0}
              onSelect={() => store.getState().selectPath(path.id)}
              onToggleEye={() => store.getState().toggleHidden(path.id)}
              onGrab={(e) => grab(path, index, e)}
              onKeyMove={(step) => keyMove(path, index, step)}
            />
          ))}
        </ul>
      )}
      {liftedPath && liftedBox ? (
        <LiftedRow path={liftedPath} selected={liftedPath.id === selectedPathId} hidden={hiddenPathIds.has(liftedPath.id)} box={liftedBox} lifted={drag !== null && !reduced} settling={settle !== null} />
      ) : null}
      <div role="status" aria-live="polite" className="dm-visually-hidden">
        {announcement}
      </div>
    </section>
  )
}
