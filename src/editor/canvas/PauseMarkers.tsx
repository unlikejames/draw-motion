import type { KeyboardEvent, MouseEvent } from 'react'
import { pointAt, preparePath } from '../../engine'
import type { PauseSelection } from '../../store/editorStore'
import type { Scene } from '../../render/scene'

/** The size of a click target on screen, in CSS pixels (the 44px minimum is a diameter). */
export const MARKER_HIT_RADIUS = 22
const RING_RADIUS = 19

export interface PauseMarkersProps {
  scene: Scene
  hiddenPathIds: ReadonlySet<string>
  /** CSS pixels per scene pixel. */
  scale: number
  selected: PauseSelection | null
  /** Called when the user clicks or presses Enter or Space on a marker. */
  onActivate: (selection: PauseSelection) => void
}

/**
 * An SVG layer above the canvas for editing marks only: one target per pause point of every visible path,
 * and a ring on the selected one. The marker itself is drawn on the canvas.
 */
export function PauseMarkers({ scene, hiddenPathIds, scale, selected, onActivate }: PauseMarkersProps) {
  const unit = 1 / scale
  const marks = scene.paths.flatMap((path, pathNumber) => {
    if (hiddenPathIds.has(path.id) || path.showLine === false || path.points.length < 2) return []
    const prepared = preparePath(path.points)
    return path.pauses.map((pause, index) => {
      const { x, y } = pointAt(prepared, pause.at)
      return { path, pathNumber, index, count: path.pauses.length, x, y }
    })
  })

  return (
    <svg className="dm-markers" viewBox={`0 0 ${scene.width} ${scene.height}`} width={scene.width * scale} height={scene.height * scale} aria-label="Pause points">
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
            <circle className="dm-marker__ring" cx={m.x} cy={m.y} r={RING_RADIUS * unit} />
            <circle className="dm-marker__hit" cx={m.x} cy={m.y} r={MARKER_HIT_RADIUS * unit} />
          </g>
        )
      })}
    </svg>
  )
}
