import { useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import type { Path, Point } from '../../engine'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { HIT_PX, hitTest, moveBox } from '../draw/hitTest'
import { objectAt } from '../draw/objectHit'
import type { Hit } from '../draw/hitTest'
import { movePathFrom, resizePathFrom, rotatePathFrom, stretchPathFrom } from '../draw/transformPath'
import type { BoxCorner, BoxSide } from '../draw/transformPath'
import type { MotionObject } from '../../render/scene'
import { nearestOnPolyline } from '../draw/bezier'
import { addPause } from '../../store/documentEdits'
import { sceneToScreen, screenToScene } from './view'
import pauseMarker from '../assets/figma/pause-marker.svg'
import { UI_SCALE } from '../uiScale'
import type { View } from './view'

/** A drag only starts after the pointer moved this far (screen pixels), so a click never moves anything. */
export const DRAG_START_PX = 3
/** The corner handles of the box (Figma 03, 18:5178): 7 x 7 screen pixels, square, black. */
export const CORNER_PX = 7
export const CORNER_RADIUS = 0
/** The box itself (Figma 03 "Selection" 18:5177, 2026-11-25): square corners; each handle is centred on its corner. */
export const BOX_RADIUS = 0

type Drag =
  | { kind: 'move'; original: Path; start: Point; startScreen: Point; started: boolean }
  | { kind: 'resize'; original: Path; objects: MotionObject[]; corner: BoxCorner; start: Point; startScreen: Point; started: boolean }
  | { kind: 'rotate'; original: Path; center: Point; startAngle: number; start: Point; startScreen: Point; started: boolean }
  | { kind: 'stretch'; original: Path; side: BoxSide; start: Point; startScreen: Point; started: boolean }

/** The pause-mode hint above the faded marker (Figma 278:9907). */
export const PAUSE_HINT = 'Click where the objects should stop for a moment · Esc to cancel'
/** The hint's bottom sits this far above the marker's centre (Figma: marker centre y 578, hint bottom 548). */
export const PAUSE_HINT_GAP = 30

/** Pause mode (Figma 278:8060): a faded pause marker (55%) at the spot on the path under the pointer, and the hint above it. */
function PauseGhost({ at }: { at: Point }) {
  return (
    <>
      <img className="dm-pause-ghost" data-testid="pause-ghost" src={pauseMarker} alt="" width={30} height={30} style={{ left: at.x - 15, top: at.y - 15 }} />
      <div className="dm-canvas-hint" role="status" style={{ left: at.x / UI_SCALE, top: (at.y - PAUSE_HINT_GAP * UI_SCALE) / UI_SCALE }}>
        {PAUSE_HINT}
      </div>
    </>
  )
}

/**
 * The rotate cursor: a curved arrow, black with a white edge so it shows on the scene and on the dark workspace. CSS has no
 * rotate cursor; Figma has none to export, so it is drawn here (listed in VISUAL_CHECK).
 */
export const ROTATE_CURSOR =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M6 15a7 7 0 1 1 7 5' fill='none' stroke='white' stroke-width='5' stroke-linecap='round'/%3E%3Cpath d='M6 15a7 7 0 1 1 7 5' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'/%3E%3Cpath d='M2 12l4 5 4-5z' fill='black' stroke='white' stroke-width='1.5' stroke-linejoin='round'/%3E%3C/svg%3E\") 12 12, crosshair"

/** The cursor for what is under the pointer. */
export function cursorFor(hit: Hit): string {
  if (hit.kind === 'corner') return hit.corner === 0 || hit.corner === 2 ? 'nwse-resize' : 'nesw-resize'
  if (hit.kind === 'rotate') return ROTATE_CURSOR
  if (hit.kind === 'edge') return hit.side === 'left' || hit.side === 'right' ? 'ew-resize' : 'ns-resize'
  if (hit.kind === 'box') return 'move'
  if (hit.kind === 'line') return 'pointer'
  return 'default'
}

/**
 * The Move tool on the canvas: click a line (or a moving object) to select its path, click empty space to unselect; drag inside
 * the selected path's box to move it; drag any corner handle to resize it with its objects (proportions kept, the opposite corner stays); drag an edge line to stretch it wider, narrower, taller or shorter (the opposite edge stays; its objects keep their
 * size); drag just outside any corner to rotate it about the box centre (Shift: 15 degree steps). Each drag is one undo step. A path has no
 * editable points (James, 2026-11-25). The box and its corner are drawn here, in screen pixels, so they keep their size at
 * every zoom. They are never part of an export.
 */
export function MoveLayer({ view, spaceDown, getTime = () => 0 }: { view: View; spaceDown: boolean; getTime?: () => number }) {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const selectedPathId = useEditor((s) => s.selectedPathId)
  const hidden = useEditor((s) => s.hiddenPathIds)
  const drag = useRef<Drag | null>(null)
  const [cursor, setCursor] = useState('default')
  const pauseMode = useEditor((s) => s.subTool === 'pausePoint')
  // Pause mode: the faded marker that follows the pointer along the selected path (Figma 278:9902), in scene units
  const [ghost, setGhost] = useState<Point | null>(null)
  const viewRef = useRef(view)
  viewRef.current = view

  const selected = scene.paths.find((p) => p.id === selectedPathId && !hidden.has(p.id))
  const box = selected ? moveBox(selected, view.scale) : null

  const local = (e: ReactPointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const hitAt = (screen: Point): Hit => {
    const s = store.getState()
    return hitTest(screenToScene(viewRef.current, screen), {
      scene: s.document,
      selectedPathId: s.selectedPathId,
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
      // On an object: its path is selected (nothing is unselected). On empty scene or workspace: the path is unselected.
      // Not an undo step. Clicks in the panels and bars never reach this layer.
      const object = objectAt(s.document, getTime(), screenToScene(viewRef.current, screen), s.hiddenPathIds)
      if (object) s.selectPath(object.pathId)
      else s.selectPath(null)
      return
    }
    if (hit.kind === 'line' && hit.pathId !== s.selectedPathId) {
      s.selectPath(hit.pathId)
      return
    }
    const path = s.document.paths.find((p) => p.id === s.selectedPathId)
    if (!path) return
    const start = screenToScene(viewRef.current, screen)
    // A sub-tool is on: a click does its job; nothing is dragged.
    if (s.subTool !== null) {
      runSubTool(s.subTool, path, start)
      return
    }
    s.selectPause(null)
    if (hit.kind === 'corner') {
      const objects = s.document.objects.filter((o) => o.pathId === path.id)
      drag.current = { kind: 'resize', original: path, objects, corner: hit.corner, start, startScreen: screen, started: false }
    } else if (hit.kind === 'edge') {
      drag.current = { kind: 'stretch', original: path, side: hit.side, start, startScreen: screen, started: false }
    } else if (hit.kind === 'rotate') {
      const b = moveBox(path, viewRef.current.scale)
      if (!b) return
      const startAngle = Math.atan2(start.y - b.center.y, start.x - b.center.x)
      drag.current = { kind: 'rotate', original: path, center: b.center, startAngle, start, startScreen: screen, started: false }
    } else {
      drag.current = { kind: 'move', original: path, start, startScreen: screen, started: false }
    }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  /** The place on the selected path under the pointer, if it is near enough (sub-tools). */
  const onSelectedLine = (p: Point) => {
    const s = store.getState()
    const path = s.document.paths.find((q) => q.id === s.selectedPathId)
    const near = path ? nearestOnPolyline(path.points, p) : null
    return near && near.distance <= HIT_PX / viewRef.current.scale ? near : null
  }

  const runSubTool = (id: string, path: Path, p: Point) => {
    if (id !== 'pausePoint') return
    const s = store.getState()
    const near = onSelectedLine(p)
    if (!near) return
    const before = s.document
    s.edit(addPause(path.id, near.at, 1))
    // One pause per click: pause mode turns off, and the new pause's popover opens
    s.setSubTool(null)
    setGhost(null)
    const after = store.getState()
    if (after.document !== before) {
      const pauses = after.document.paths.find((q) => q.id === path.id)?.pauses ?? []
      after.selectPause({ pathId: path.id, index: pauses.findIndex((q) => q.at === near.at) })
    }
  }

  const onPointerMove = (e: ReactPointerEvent) => {
    const screen = local(e)
    const d = drag.current
    if (!d) {
      const s = store.getState()
      if (s.subTool === 'pausePoint') {
        const near = onSelectedLine(screenToScene(viewRef.current, screen))
        setGhost(near ? near.point : null)
        setCursor(near ? 'pointer' : 'default')
        return
      }
      if (ghost) setGhost(null)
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
    const edit =
      d.kind === 'move'
        ? movePathFrom(d.original, delta)
        : d.kind === 'resize'
          ? resizePathFrom(d.original, delta, d.objects, d.corner)
          : d.kind === 'stretch'
            ? stretchPathFrom(d.original, delta, d.side)
            : rotatePathFrom(d.original, d.center, Math.atan2(p.y - d.center.y, p.x - d.center.x) - d.startAngle, e.shiftKey)
    store.getState().edit(edit)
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
  // The box is drawn in its own (turned) frame: a plain rectangle round the centre, turned with the path.
  const c = box ? sceneToScreen(view, box.center) : null
  const tl = box && c ? { x: c.x - box.hw * view.scale, y: c.y - box.hh * view.scale } : null
  const br = box && c ? { x: c.x + box.hw * view.scale, y: c.y + box.hh * view.scale } : null
  const boxTurn = box && c && box.angle !== 0 ? `rotate(${(box.angle * 180) / Math.PI} ${c.x} ${c.y})` : undefined

  return (
    <div
      className="dm-drawlayer dm-drawlayer--move"
      data-testid="draw-surface"
      style={{ cursor }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onClick={(e) => e.stopPropagation()}
    >
      {tl && br && (
        <svg className="dm-editmarks" width="100%" height="100%" aria-label="Selected path">
          <g data-testid="move-box-frame" transform={boxTurn}>
            <rect
              className="dm-box"
              data-testid="move-box"
              x={tl.x}
              y={tl.y}
              width={Math.max(0, br.x - tl.x)}
              height={Math.max(0, br.y - tl.y)}
              rx={BOX_RADIUS}
              tabIndex={0}
              role="button"
              aria-label={`Path ${pathNumber}: arrow keys move it, Shift for bigger steps`}
              onKeyDown={onBoxKey}
            />
            {/* Four corner handles (Figma 03, 18:5178-18:5181), centred on the corners. Each one resizes; dragging just
                outside any corner rotates. */}
            {[
              { id: 'top-left', x: tl.x, y: tl.y },
              { id: 'top-right', x: br.x, y: tl.y },
              { id: 'bottom-left', x: tl.x, y: br.y },
              { id: 'bottom-right', x: br.x, y: br.y },
            ].map((h) => (
              <rect
                key={h.id}
                className="dm-box__corner"
                data-testid={h.id === 'bottom-right' ? 'resize-handle' : `corner-${h.id}`}
                x={h.x - CORNER_PX / 2}
                y={h.y - CORNER_PX / 2}
                width={CORNER_PX}
                height={CORNER_PX}
                rx={CORNER_RADIUS}
              />
            ))}
          </g>
        </svg>
      )}
      {pauseMode && ghost ? <PauseGhost at={sceneToScreen(view, ghost)} /> : null}
    </div>
  )
}
