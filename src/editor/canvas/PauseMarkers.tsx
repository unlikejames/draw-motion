import type { KeyboardEvent, MouseEvent } from 'react'
import { pointAt, preparePath } from '../../engine'
import type { PauseSelection } from '../../store/editorStore'
import type { Scene } from '../../render/scene'
import removeX from '../assets/figma/marker-remove-x.svg'
import { sceneToScreen } from './view'
import type { View } from './view'

/** The size of a click target on screen, in CSS pixels (the 44px minimum is a diameter). It never changes with the zoom. */
export const MARKER_HIT_RADIUS = 22
/** The marker's own disc (Figma 260:5790: 30 x 30). Inside it a click always selects, even where the x's click area reaches. */
export const MARKER_BODY_RADIUS = 15
/**
 * Where the x badge sits from the marker's centre (Figma 260:5790: a 16 x 16 badge at left 24, top 0 of the 40 x 40 frame,
 * whose marker centre is at 20, 20).
 */
export const BADGE_OFFSET = { x: 12, y: -12 }
/** The exported x picture is 33.6 x 33.6 with its shadow; the 16px badge's centre is at 16.8, 12.8 in it. */
const X_PICTURE = { size: 33.6, cx: 16.8, cy: 12.8 }

export interface PauseMarkersProps {
  scene: Scene
  hiddenPathIds: ReadonlySet<string>
  view: View
  /** The size of the workspace, in CSS pixels. */
  width: number
  height: number
  selected: PauseSelection | null
  /** Only these paths' pauses take clicks (the selected ones). Absent: every path's. */
  onlyPathIds?: ReadonlySet<string>
  /** Called when the user clicks or presses Enter or Space on a marker: it selects it. */
  onActivate: (selection: PauseSelection) => void
  /** Called when the user clicks the x badge (or presses Enter or Space on it): it removes that pause point. */
  onRemove: (selection: PauseSelection) => void
}

const keyPress = (run: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    e.stopPropagation()
    run()
  }
}

/**
 * An SVG layer above the canvas for editing marks only: one target per pause point of every visible line. Hovering (or
 * focusing) a marker shows a round x badge at its top right (Figma "Pause point marker" 260:5790, Hover); clicking the x
 * removes that pause. The marker itself, dark when selected, is drawn on the canvas. Everything here is in screen pixels, so
 * the targets keep their size at every zoom.
 */
export function PauseMarkers({ scene, hiddenPathIds, view, width, height, selected, onActivate, onRemove, onlyPathIds }: PauseMarkersProps) {
  const marks = scene.paths.flatMap((path, pathNumber) => {
    if (hiddenPathIds.has(path.id) || path.showLine === false || path.points.length < 2 || (onlyPathIds && !onlyPathIds.has(path.id))) return []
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
        const selection = { pathId: m.path.id, index: m.index }
        const name = `Pause point ${m.index + 1} of ${m.count} on Path ${m.pathNumber + 1}`
        const select = (e: MouseEvent) => {
          e.stopPropagation()
          onActivate(selection)
        }
        const bx = m.x + BADGE_OFFSET.x
        const by = m.y + BADGE_OFFSET.y
        return (
          <g key={`${m.path.id}:${m.index}`} className={isSelected ? 'dm-marker-wrap dm-marker-wrap--selected' : 'dm-marker-wrap'} data-testid={`pause-marker-${m.path.id}-${m.index}`}>
            <g className="dm-marker" role="button" tabIndex={0} aria-pressed={isSelected} aria-label={name} onClick={select} onKeyDown={keyPress(() => onActivate(selection))}>
              <circle className="dm-marker__hit" cx={m.x} cy={m.y} r={MARKER_HIT_RADIUS} />
            </g>
            <g
              className="dm-marker__x"
              role="button"
              tabIndex={0}
              aria-label={`Remove ${name.charAt(0).toLowerCase()}${name.slice(1)}`}
              onClick={(e: MouseEvent) => {
                e.stopPropagation()
                onRemove(selection)
              }}
              onKeyDown={keyPress(() => onRemove(selection))}
            >
              <circle className="dm-marker__x-hit" cx={bx} cy={by} r={MARKER_HIT_RADIUS} />
              <image href={removeX} x={bx - X_PICTURE.cx} y={by - X_PICTURE.cy} width={X_PICTURE.size} height={X_PICTURE.size} />
            </g>
            {/* The marker's disc stays on top of the x's click area, so a click on the marker always selects it. */}
            <circle className="dm-marker__body" cx={m.x} cy={m.y} r={MARKER_BODY_RADIUS} onClick={select} aria-hidden="true" />
          </g>
        )
      })}
    </svg>
  )
}
