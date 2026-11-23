import { useEffect, useRef, useState } from 'react'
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
  onSelect: () => void
  onToggleEye: () => void
  onGrab: (event: ReactMouseEvent) => void
  onKeyMove: (step: -1 | 1) => void
}

/** One path in the Motion Stack: grab it by the dots to reorder, select it, or hide and show it with the eye. */
export function MotionRow({ path, number, count, selected, hidden, dragging, onSelect, onToggleEye, onGrab, onKeyMove }: RowProps) {
  const name = `Path ${number}`
  const onHandleKey = (e: KeyboardEvent) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    onKeyMove(e.key === 'ArrowUp' ? -1 : 1)
  }
  return (
    <li className={['dm-row', selected ? 'dm-row--selected' : '', dragging ? 'dm-row--dragging' : ''].filter(Boolean).join(' ')} data-path-id={path.id}>
      <button
        type="button"
        className="dm-handle"
        aria-label={`Move ${name} (place ${number} of ${count}). Hold Alt or Option and press the up or down arrow to move it.`}
        title="Drag to change the layer order"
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

interface Drag {
  id: string
  from: number
  /** The gap the row would drop into: 0 is above the first row, n is below the last. */
  gap: number
}

/** The Motion Stack: every path of the scene, in layer order (the top row draws on top). */
export function MotionStack() {
  const store = useEditorStoreApi()
  const paths = useEditor((s) => s.document.paths)
  const selectedPathId = useEditor((s) => s.selectedPathId)
  const hiddenPathIds = useEditor((s) => s.hiddenPathIds)
  const listRef = useRef<HTMLUListElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [dropTop, setDropTop] = useState(0)
  const [announcement, setAnnouncement] = useState('')

  const rowRects = () => Array.from(listRef.current?.children ?? []).filter((el) => el.tagName === 'LI').map((el) => el.getBoundingClientRect())

  // While a row is being dragged, follow the mouse. Drop on release, cancel with Esc.
  useEffect(() => {
    if (!drag) return
    const onMove = (e: MouseEvent) => {
      const rects = rowRects()
      const gap = gapForPointer(e.clientY, rects)
      const listTop = listRef.current?.getBoundingClientRect().top ?? 0
      const line = gap < rects.length ? (rects[gap]?.top ?? 0) - 2 : (rects[rects.length - 1]?.bottom ?? 0) + 2
      setDropTop(line - listTop)
      setDrag((d) => (d ? { ...d, gap } : d))
    }
    const onUp = () => {
      const to = targetIndexForGap(drag.from, drag.gap)
      setDrag(null)
      if (to !== drag.from) {
        store.getState().edit(movePath(drag.id, to))
        setAnnouncement(`Moved to place ${to + 1} of ${paths.length}`)
      }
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

  const grab = (path: Path, index: number, e: ReactMouseEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    store.getState().selectPath(path.id) // the dragged row stays selected
    const rects = rowRects()
    const gap = gapForPointer(e.clientY, rects)
    const listTop = listRef.current?.getBoundingClientRect().top ?? 0
    const line = gap < rects.length ? (rects[gap]?.top ?? 0) - 2 : (rects[rects.length - 1]?.bottom ?? 0) + 2
    setDropTop(line - listTop)
    setDrag({ id: path.id, from: index, gap })
  }

  const keyMove = (path: Path, index: number, step: -1 | 1) => {
    const to = index + step
    if (to < 0 || to >= paths.length) return
    store.getState().selectPath(path.id)
    store.getState().edit(movePath(path.id, to))
    setAnnouncement(`Moved to place ${to + 1} of ${paths.length}`)
  }

  const showLine = drag !== null && targetIndexForGap(drag.from, drag.gap) !== drag.from

  return (
    <section className="dm-stack" aria-labelledby="dm-stack-title">
      <h2 id="dm-stack-title" className="dm-panel__title">
        Motion Stack
      </h2>
      {paths.length === 0 ? (
        <EmptyStack />
      ) : (
        <ul className="dm-stack__list" ref={listRef}>
          {paths.map((path, index) => (
            <MotionRow
              key={path.id}
              path={path}
              number={index + 1}
              count={paths.length}
              selected={path.id === selectedPathId}
              hidden={hiddenPathIds.has(path.id)}
              dragging={drag?.id === path.id}
              onSelect={() => store.getState().selectPath(path.id)}
              onToggleEye={() => store.getState().toggleHidden(path.id)}
              onGrab={(e) => grab(path, index, e)}
              onKeyMove={(step) => keyMove(path, index, step)}
            />
          ))}
          {showLine ? <li className="dm-drop-line" style={{ top: dropTop }} aria-hidden="true" /> : null}
        </ul>
      )}
      <div role="status" aria-live="polite" className="dm-visually-hidden">
        {announcement}
      </div>
    </section>
  )
}
