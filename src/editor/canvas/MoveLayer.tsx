import { useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import type { Path, Point } from '../../engine'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { hitTest, paddedBox } from '../draw/hitTest'
import type { Hit } from '../draw/hitTest'
import { movePathFrom, resizePathFrom } from '../draw/transformPath'
import { sceneToScreen, screenToScene } from './view'
import type { View } from './view'

/** A drag only starts after the pointer moved this far (screen pixels), so a click never moves anything. */
export const DRAG_START_PX = 3
/** The resize handle at the box's bottom-right corner, in screen pixels (like the points of Figma 07). */
export const CORNER_PX = 10

type Drag = { kind: 'move' | 'resize'; original: Path; start: Point; startScreen: Point; started: boolean }

/** The cursor for what is under the pointer. */
export function cursorFor(hit: Hit): string {
  if (hit.kind === 'corner') return 'nwse-resize'
  if (hit.kind === 'box') return 'move'
  if (hit.kind === 'line' || hit.kind === 'point' || hit.kind === 'handle') return 'pointer'
  return 'default'
}

/**
 * The Move tool on the canvas: click a line to select its path; drag inside the selected path's box to move it; drag the
 * bottom-right corner to resize it (proportions kept). Each drag is one undo step. The box and its corner are drawn here,
 * in screen pixels, so they keep their size at every zoom. They are never part of an export.
 */
export function MoveLayer({ view, spaceDown }: { view: View; spaceDown: boolean }) {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const selectedPathId = useEditor((s) => s.selectedPathId)
  const hidden = useEditor((s) => s.hiddenPathIds)
  const selectedPoint = useEditor((s) => s.selectedPoint)
  const drag = useRef<Drag | null>(null)
  const [cursor, setCursor] = useState('default')
  const viewRef = useRef(view)
  viewRef.current = view

  const selected = scene.paths.find((p) => p.id === selectedPathId && !hidden.has(p.id))
  const box = selected ? paddedBox(selected.points, view.scale) : null

  const local = (e: ReactPointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const hitAt = (screen: Point): Hit => {
    const s = store.getState()
    return hitTest(screenToScene(viewRef.current, screen), {
      scene: s.document,
      selectedPathId: s.selectedPathId,
      selectedIndex: s.selectedPoint?.pathId === s.selectedPathId ? (s.selectedPoint?.index ?? null) : null,
      hiddenPathIds: s.hiddenPathIds,
      zoom: viewRef.current.scale,
    })
  }

  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0 || spaceDown) return
    e.stopPropagation()
    const screen = local(e)
    const hit = hitAt(screen)
    const s = store.getState()
    if (hit.kind === 'empty') {
      s.selectPause(null)
      s.selectPoint(null)
      return
    }
    if (hit.kind === 'line' && hit.pathId !== s.selectedPathId) {
      s.selectPath(hit.pathId)
      return
    }
    const path = s.document.paths.find((p) => p.id === s.selectedPathId)
    if (!path) return
    const kind = hit.kind === 'corner' ? 'resize' : 'move'
    s.selectPause(null)
    drag.current = { kind, original: path, start: screenToScene(viewRef.current, screen), startScreen: screen, started: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const onPointerMove = (e: ReactPointerEvent) => {
    const screen = local(e)
    const d = drag.current
    if (!d) {
      setCursor(cursorFor(hitAt(screen)))
      return
    }
    if (!d.started) {
      if (Math.hypot(screen.x - d.startScreen.x, screen.y - d.startScreen.y) < DRAG_START_PX) return
      d.started = true
      store.getState().beginGesture()
    }
    const p = screenToScene(viewRef.current, screen)
    const delta = { x: p.x - d.start.x, y: p.y - d.start.y }
    store.getState().edit(d.kind === 'move' ? movePathFrom(d.original, delta) : resizePathFrom(d.original, delta))
  }

  const end = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d) return
    drag.current = null
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    if (d.started) store.getState().endGesture()
  }

  /** Arrow keys on the focused box move the path by 1 unit, 10 with Shift; each press is one undo step. */
  const onBoxKey = (e: ReactKeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1
    const d = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } }[e.key]
    if (!d || !selected) return
    e.preventDefault()
    e.stopPropagation()
    store.getState().edit(movePathFrom(selected, d))
  }

  const pathNumber = selected ? scene.paths.indexOf(selected) + 1 : 0
  const tl = box ? sceneToScreen(view, { x: box.left, y: box.top }) : null
  const br = box ? sceneToScreen(view, { x: box.right, y: box.bottom }) : null

  return (
    <div
      className="dm-drawlayer dm-drawlayer--move"
      data-testid="draw-layer"
      style={{ cursor }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onClick={(e) => e.stopPropagation()}
    >
      {tl && br && (
        <svg className="dm-editmarks" width="100%" height="100%" aria-label="Selected path">
          <rect
            className="dm-box"
            data-testid="move-box"
            x={tl.x}
            y={tl.y}
            width={Math.max(0, br.x - tl.x)}
            height={Math.max(0, br.y - tl.y)}
            tabIndex={0}
            role="button"
            aria-label={`Path ${pathNumber}: arrow keys move it, Shift for bigger steps`}
            onKeyDown={onBoxKey}
          />
          <rect className="dm-box__corner" data-testid="resize-handle" x={br.x - CORNER_PX / 2} y={br.y - CORNER_PX / 2} width={CORNER_PX} height={CORNER_PX} />
          {selectedPoint && <g data-point={selectedPoint.index} />}
        </svg>
      )}
    </div>
  )
}
