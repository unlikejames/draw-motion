import { useEffect, useRef } from 'react'
import { objectsOnPath } from '../../render/scene'
import { setPauseAll, setPauseSeconds } from '../../store/documentEdits'
import { HOLD_STEP, MAX_HOLD_SECONDS, holdFor } from '../../store/pauseHolds'
import type { PausePoint } from '../../engine'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { objectNames } from '../objectLabel'
import { figma } from '../figma'
import pointer from '../assets/figma/popover-pointer.svg'
import { ObjectPicture } from './ObjectPicture'
import { SecondsField } from './SecondsField'

export { formatSeconds } from '../../store/pauseHolds'

/** Figma 276:2511: 274 wide with one stepper (one object or none), 298 with the list (12 + 272 + 12 + the border). */
export const POPOVER_WIDTH = { single: 274, list: 298 }
/** With more objects than this, the list scrolls inside the popover (276:2603). */
export const MAX_ROWS_SHOWN = 5
/** The pointer's tip sits this far below the marker's centre (Figma: marker centre y 481, pointer top 503). */
export const POINTER_GAP = 22
/** The popover's top is the pointer's top + 7 (the 8px pointer overlaps the 1px border). */
const POINTER_HEIGHT = 7
const EDGE = 8

/** Where the popover goes, in screen pixels of the workspace: centred under the marker, kept inside the workspace. */
export function popoverPlace(marker: { x: number; y: number }, width: number, workspaceWidth: number, scale: number): { left: number; top: number; pointerLeft: number } {
  const w = width * scale
  const left = Math.min(Math.max(EDGE, marker.x - w / 2), Math.max(EDGE, workspaceWidth - EDGE - w))
  return { left, top: marker.y + (POINTER_GAP + POINTER_HEIGHT) * scale, pointerLeft: (marker.x - left) / scale - 8 }
}

/** The time every object holds for, or null when they differ ("All objects" then shows "–"). */
export function sharedHold(pause: PausePoint, objectIds: readonly string[]): number | null {
  if (objectIds.length === 0) return pause.seconds
  const first = holdFor(pause, objectIds[0] as string)
  return objectIds.every((id) => holdFor(pause, id) === first) ? first : null
}

export interface PausePopoverProps {
  pathId: string
  pauseIndex: number
  /** The marker's centre, in screen pixels of the workspace. */
  marker: { x: number; y: number }
  workspaceWidth: number
  /** The UI scale: the popover is chrome, so it is drawn at the same scale as the panels. */
  scale: number
  onClose: () => void
}

/** A − / + stepper with a typeable value. `value` null is "different times": it shows "–" and ± step from `base`. */
function Stepper({ value, base = value ?? 0, label, onChange, small = false }: { value: number | null; base?: number; label: string; onChange: (s: number) => void; small?: boolean }) {
  return (
    <div className={small ? 'dm-stepper dm-stepper--small' : 'dm-stepper dm-stepper--pause'} role="group" aria-label={label}>
      <button type="button" className="dm-stepper__button" aria-label="Less time" disabled={value !== null && value <= 0} onClick={() => onChange(base - HOLD_STEP)}>
        −
      </button>
      <SecondsField value={value} label={label} onChange={onChange} unit={small ? 's' : 'sec'} small={small} />
      <button type="button" className="dm-stepper__button" aria-label="More time" disabled={value !== null && value >= MAX_HOLD_SECONDS} onClick={() => onChange(base + HOLD_STEP)}>
        +
      </button>
    </div>
  )
}

/**
 * The pause point popover in one step (Figma "Pause popover — one step (25 Nov)" 276:2511): it opens under the marker with
 * "Pause here" and every object of the path already listed. "All objects" gives everyone the same time (it shows "–" while
 * the times differ); each row below sets that object's own time (0 s = it passes). A path with one object, or none, shows
 * just the single stepper. More than 5 objects scroll inside. The rows only set times. Escape or a press outside closes it.
 * Every change is one undo step.
 */
export function PausePopover({ pathId, pauseIndex, marker, workspaceWidth, scale, onClose }: PausePopoverProps) {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const root = useRef<HTMLDivElement>(null)
  const path = scene.paths.find((p) => p.id === pathId)
  const pause = path?.pauses[pauseIndex]

  // A press anywhere outside closes it. A press on a pause marker is left to the marker (it selects that one instead).
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target instanceof Element ? e.target : null
      if (!target || root.current?.contains(target) || target.closest('.dm-marker-wrap')) return
      onClose()
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [onClose])

  if (!path || !pause) return null
  const objects = objectsOnPath(scene, pathId)
  const names = objectNames(scene.objects)
  const edit = store.getState().edit
  const list = objects.length > 1
  const shared = sharedHold(
    pause,
    objects.map((o) => o.id),
  )
  const setAll = (s: number) => edit(setPauseAll(pathId, pauseIndex, s))
  const place = popoverPlace(marker, list ? POPOVER_WIDTH.list : POPOVER_WIDTH.single, workspaceWidth, scale)

  return (
    <div
      ref={root}
      className={list ? 'dm-pause-popover dm-pause-popover--list' : 'dm-pause-popover'}
      role="dialog"
      aria-label="Pause point"
      style={{ left: place.left / scale, top: place.top / scale }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          onClose()
        }
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <img className="dm-pause-popover__pointer" src={pointer} alt="" width={16} height={8} style={{ left: place.pointerLeft }} />
      <div className="dm-pause-popover__header">
        <img src={figma.pause.badge} alt="" width={22} height={22} />
        <h2 className="dm-pause-popover__title">Pause here</h2>
      </div>
      {list ? (
        <>
          <div className="dm-each-row dm-each-row--all">
            <span className="dm-each-row__name dm-each-row__name--all">All objects</span>
            <Stepper small value={shared} base={shared ?? pause.seconds} label="Seconds for all objects" onChange={setAll} />
          </div>
          <div className="dm-pause-popover__divider" aria-hidden="true" />
          <ul className={objects.length > MAX_ROWS_SHOWN ? 'dm-pause-popover__rows dm-pause-popover__rows--scroll' : 'dm-pause-popover__rows'} aria-label="Each object">
            {objects.map((object) => {
              const seconds = holdFor(pause, object.id)
              const name = names.get(object.id) ?? ''
              return (
                <li key={object.id} className="dm-each-row">
                  <span className="dm-each-row__thumb">
                    <ObjectPicture object={object} size={20} />
                  </span>
                  <span className="dm-each-row__name">{name}</span>
                  <Stepper small value={seconds} label={`Seconds for ${name}`} onChange={(s) => edit(setPauseSeconds(pathId, pauseIndex, object.id, s))} />
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <Stepper value={shared ?? pause.seconds} label={objects[0] ? `Seconds for ${names.get(objects[0].id) ?? ''}` : 'Seconds'} onChange={setAll} />
      )}
    </div>
  )
}
