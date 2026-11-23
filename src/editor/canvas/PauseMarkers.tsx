import type { KeyboardEvent, MouseEvent } from 'react'
import { pointAt, preparePath } from '../../engine'
import type { PauseSelection } from '../../store/editorStore'
import type { Scene } from '../../render/scene'
import { sceneToScreen } from './view'
import type { View } from './view'

/** The size of a click target on screen, in CSS pixels (the 44px minimum is a diameter). It never changes with the zoom. */
export const MARKER_HIT_RADIUS = 22
const RING_RADIUS = 19

export interface PauseMarkersProps {
  scene: Scene
  hiddenPathIds: ReadonlySet<string>
  view: View
  /** The size of the workspace, in CSS pixels. */
  width: number
  height: number
  selected: PauseSelection | null
  /** Called when the user clicks or presses Enter or Space on a marker. */
  onActivate: (selection: PauseSelection) => void
}

/**
 * An SVG layer above the canvas for editing marks only: one target per pause point of every visible line, and a ring on the
 * selected one. It is drawn in screen pixels, so the targets and the ring keep their size at every zoom. The marker itself is drawn on the canvas.
 */
export function PauseMarkers({ scene, hiddenPathIds, view, width, height, selected, onActivate }: PauseMarkersProps) {
  const marks = scene.paths.flatMap((path, pathNumber) => {
    if (hiddenPathIds.has(path.id) || path.showLine === false || path.points.length < 2) return []
    const prepared = preparePath(path.points)
    return path.pauses.map((pause, index) => {
      const { x, y } = sceneToScreen(view, pointAt(prepared, pause.at))
      return { path, pathNumber, index, count: path.pauses.length, x, y }
    })
  })

  return (
    <svg className="dm-markers" viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-label="Pause points">
      {marks.map((m) => {
        const isSelected = selected?.pathId === m.path.id && selected.index === m.index
        const activate = () => onActivate({ pathId: m.path.id, index: m.index })
        return (
          <g
            key={`${m.path.id}:${m.index}`}
            className={isSelected ? 'dm-marker dm-marker--selected' : 'dm-marker'}
            role="button"
            tabIndex={0}
            aria-pressed={isSelected}
            aria-label={`Pause point ${m.index + 1} of ${m.count} on Path ${m.pathNumber + 1}`}
            onClick={(e: MouseEvent) => {
              e.stopPropagation()
              activate()
            }}
            onKeyDown={(e: KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                e.stopPropagation()
                activate()
              }
            }}
          >
            <circle className="dm-marker__ring" cx={m.x} cy={m.y} r={RING_RADIUS} />
            <circle className="dm-marker__hit" cx={m.x} cy={m.y} r={MARKER_HIT_RADIUS} />
          </g>
        )
      })}
    </svg>
  )
}
