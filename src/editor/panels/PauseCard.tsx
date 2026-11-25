import { useEffect, useRef, useState } from 'react'
import { objectsOnPath } from '../../render/scene'
import { samePauseForAll, setPauseDefault, setPauseSeconds } from '../../store/documentEdits'
import { HOLD_STEP, MAX_HOLD_SECONDS, holdFor } from '../../store/pauseHolds'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { objectNames } from '../objectLabel'
import { figma } from '../figma'
import backIcon from '../assets/figma/popover-back.svg'
import chevronRight from '../assets/figma/popover-chevron-right.svg'
import pointer from '../assets/figma/popover-pointer.svg'
import { ObjectPicture } from './ObjectPicture'
import { SecondsField } from './SecondsField'

export { formatSeconds } from '../../store/pauseHolds'

/** Figma 262:6583 and 263:3877: the popover is 274 wide, 298 in the "Each object" view. */
export const POPOVER_WIDTH = { main: 274, each: 298 }
/** The pointer's tip sits this far below the marker's centre (Figma: marker centre y 481, pointer top 503). */
export const POINTER_GAP = 22
/** The popover's top is the pointer's top + 7 (the 8px pointer overlaps the 1px border). */
const POINTER_HEIGHT = 7
const EDGE = 8

export const EACH_HINT = '0 s means it passes without stopping'

/** Where the popover goes, in screen pixels of the workspace: centred under the marker, kept inside the workspace. */
export function popoverPlace(marker: { x: number; y: number }, width: number, workspaceWidth: number, scale: number): { left: number; top: number; pointerLeft: number } {
  const w = width * scale
  const left = Math.min(Math.max(EDGE, marker.x - w / 2), Math.max(EDGE, workspaceWidth - EDGE - w))
  return { left, top: marker.y + (POINTER_GAP + POINTER_HEIGHT) * scale, pointerLeft: (marker.x - left) / scale - 8 }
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

function Stepper({ value, label, onChange, small = false }: { value: number; label: string; onChange: (s: number) => void; small?: boolean }) {
  return (
    <div className={small ? 'dm-stepper dm-stepper--small' : 'dm-stepper dm-stepper--pause'} role="group" aria-label={label}>
      <button type="button" className="dm-stepper__button" aria-label="Less time" disabled={value <= 0} onClick={() => onChange(value - HOLD_STEP)}>
        −
      </button>
      <SecondsField value={value} label={label} onChange={onChange} unit={small ? 's' : 'sec'} small={small} />
      <button type="button" className="dm-stepper__button" aria-label="More time" disabled={value >= MAX_HOLD_SECONDS} onClick={() => onChange(value + HOLD_STEP)}>
        +
      </button>
    </div>
  )
}

/**
 * The pause point popover (Figma 262:4654): opens under the marker that was clicked, with a pointer up to it. "Pause here"
 * sets the time for every object; "Different time for each object" opens the "Each object" view (263:1973), one row per
 * object, where 0 s means it passes. Escape or a click outside closes it. Every change is one undo step.
 */
export function PausePopover({ pathId, pauseIndex, marker, workspaceWidth, scale, onClose }: PausePopoverProps) {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const [view, setView] = useState<'main' | 'each'>('main')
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
  const place = popoverPlace(marker, POPOVER_WIDTH[view], workspaceWidth, scale)

  return (
    <div
      ref={root}
      className={view === 'each' ? 'dm-pause-popover dm-pause-popover--each' : 'dm-pause-popover'}
      role="dialog"
      aria-label={view === 'each' ? 'Pause point: each object' : 'Pause point'}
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
      {view === 'main' ? (
        <>
          <div className="dm-pause-popover__header">
            <img src={figma.pause.badge} alt="" width={22} height={22} />
            <h2 className="dm-pause-popover__title">Pause here</h2>
          </div>
          <Stepper value={pause.seconds} label="Seconds for every object" onChange={(s) => edit(setPauseDefault(pathId, pauseIndex, s))} />
          <button type="button" className="dm-pause-popover__link" onClick={() => setView('each')}>
            Different time for each object
            <img src={chevronRight} alt="" width={16} height={16} />
          </button>
        </>
      ) : (
        <>
          <button type="button" className="dm-pause-popover__back" aria-label="Back to Pause here" onClick={() => setView('main')}>
            <img src={backIcon} alt="" width={16} height={16} />
            <span className="dm-pause-popover__title">Each object</span>
          </button>
          <p className="dm-pause-popover__hint">{EACH_HINT}</p>
          <ul className="dm-pause-popover__rows" aria-label="Each object">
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
          <button type="button" className="dm-pause-popover__same" disabled={!pause.overrides} onClick={() => edit(samePauseForAll(pathId, pauseIndex))}>
            Use the same time for all
          </button>
        </>
      )}
    </div>
  )
}
