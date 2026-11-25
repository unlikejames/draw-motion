import { useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import type { Path, Point } from '../../engine'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { hitTest, moveBox } from '../draw/hitTest'
import { objectAt } from '../draw/objectHit'
import type { Hit } from '../draw/hitTest'
import { movePathFrom, resizePathFrom, rotatePathFrom } from '../draw/transformPath'
import type { MotionObject } from '../../render/scene'
import { addAnchorNear, moveAnchor, moveHandle, removeAnchor, setSmooth } from '../draw/anchorEdits'
import { nearestOnPolyline } from '../draw/bezier'
import { HIT_PX } from '../draw/hitTest'
import { addPause } from '../../store/documentEdits'
import addPointHover from '../assets/figma/add-point-hover.svg'
import { sceneToScreen, screenToScene } from './view'
import type { View } from './view'

/** A drag only starts after the pointer moved this far (screen pixels), so a click never moves anything. */
export const DRAG_START_PX = 3
/** The resize handle at the box's bottom-right corner, in screen pixels (like the points of Figma 07). */
export const CORNER_PX = 10
/** A point of the selected path (Figma 07 "Anchor" 85:4126): a 10 px square, white with a 1.5 px indigo border; filled when selected. */
export const POINT_PX = 10
/** A handle (Figma 07 "Handles" 85:4122): a circle of radius 4, white with a 1.5 px indigo border, on a 1 px indigo line. */
export const HANDLE_R = 4

type Drag =
  | { kind: 'move'; original: Path; start: Point; startScreen: Point; started: boolean }
  | { kind: 'resize'; original: Path; objects: MotionObject[]; start: Point; startScreen: Point; started: boolean }
  | { kind: 'rotate'; original: Path; center: Point; startAngle: number; start: Point; startScreen: Point; started: boolean }
  | { kind: 'point'; pathId: string; index: number; from: Point; start: Point; startScreen: Point; started: boolean }
  | { kind: 'handle'; pathId: string; index: number; which: 'in' | 'out'; from: Point; breakPair: boolean; start: Point; startScreen: Point; started: boolean }

/**
 * The rotate cursor: a curved arrow, black with a white edge so it shows on the scene and on the dark workspace. CSS has no
 * rotate cursor; Figma has none to export, so it is drawn here (listed in VISUAL_CHECK).
 */
export const ROTATE_CURSOR =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M6 15a7 7 0 1 1 7 5' fill='none' stroke='white' stroke-width='5' stroke-linecap='round'/%3E%3Cpath d='M6 15a7 7 0 1 1 7 5' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'/%3E%3Cpath d='M2 12l4 5 4-5z' fill='black' stroke='white' stroke-width='1.5' stroke-linejoin='round'/%3E%3C/svg%3E\") 12 12, crosshair"

/** The cursor for what is under the pointer. */
export function cursorFor(hit: Hit): string {
  if (hit.kind === 'corner') return 'nwse-resize'
  if (hit.kind === 'rotate') return ROTATE_CURSOR
  if (hit.kind === 'box') return 'move'
  if (hit.kind === 'line' || hit.kind === 'point' || hit.kind === 'handle') return 'pointer'
  return 'default'
}

/**
 * The Move tool on the canvas: click a line (or a moving object) to select its path, click empty space to unselect; drag inside
 * the selected path's box to move it; drag the bottom-right corner to resize it with its objects (proportions kept); drag just
 * outside any corner to rotate it about the box centre (Shift: 15 degree steps). Each drag is one undo step. The box and its corner are drawn here,
 * in screen pixels, so they keep their size at every zoom. They are never part of an export.
 */
export function MoveLayer({ view, spaceDown, getTime = () => 0 }: { view: View; spaceDown: boolean; getTime?: () => number }) {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const selectedPathId = useEditor((s) => s.selectedPathId)
  const hidden = useEditor((s) => s.hiddenPathIds)
  const selectedPoint = useEditor((s) => s.selectedPoint)
  const drag = useRef<Drag | null>(null)
  const [cursor, setCursor] = useState('default')
  const subTool = useEditor((s) => s.subTool)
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
      runSubTool(s.subTool, path, start, hit)
      return
    }
    s.selectPause(null)
    if (hit.kind === 'point') {
      // Alt-click switches the point between corner and smooth (a click, not a drag)
      if (e.altKey) {
        const a = path.source?.anchors[hit.index]
        if (a) s.edit(setSmooth(path.id, hit.index, !a.smooth))
        s.selectPoint({ pathId: path.id, index: hit.index })
        return
      }
      s.selectPoint({ pathId: path.id, index: hit.index })
      const from = path.source?.anchors[hit.index]?.p
      if (from) drag.current = { kind: 'point', pathId: path.id, index: hit.index, from, start, startScreen: screen, started: false }
    } else if (hit.kind === 'handle') {
      const from = path.source?.anchors[hit.index]?.[hit.which]
      if (from) drag.current = { kind: 'handle', pathId: path.id, index: hit.index, which: hit.which, from, breakPair: e.altKey, start, startScreen: screen, started: false }
    } else {
      const b = hit.kind === 'rotate' ? moveBox(path, viewRef.current.scale) : null
      if (hit.kind === 'corner') {
        const objects = s.document.objects.filter((o) => o.pathId === path.id)
        drag.current = { kind: 'resize', original: path, objects, start, startScreen: screen, started: false }
      } else if (hit.kind === 'rotate' && b) {
        const startAngle = Math.atan2(start.y - b.center.y, start.x - b.center.x)
        drag.current = { kind: 'rotate', original: path, center: b.center, startAngle, start, startScreen: screen, started: false }
      } else {
        drag.current = { kind: 'move', original: path, start, startScreen: screen, started: false }
      }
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

  const runSubTool = (id: string, path: Path, p: Point, hit: Hit) => {
    const s = store.getState()
    if (id === 'addPoint') {
      if (onSelectedLine(p)) s.edit(addAnchorNear(path.id, p))
    } else if (id === 'removePoint') {
      if (hit.kind === 'point') {
        s.edit(removeAnchor(path.id, hit.index))
        s.selectPoint(null)
      }
    } else if (id === 'pausePoint') {
      const near = onSelectedLine(p)
      if (!near) return
      const before = s.document
      s.edit(addPause(path.id, near.at, 1))
      const after = store.getState()
      if (after.document !== before) {
        const pauses = after.document.paths.find((q) => q.id === path.id)?.pauses ?? []
        after.selectPause({ pathId: path.id, index: pauses.findIndex((q) => q.at === near.at) })
      }
    }
  }

  const onPointerMove = (e: ReactPointerEvent) => {
    const screen = local(e)
    const d = drag.current
    if (!d) {
      const s = store.getState()
      if (s.subTool === 'addPoint') {
        const near = onSelectedLine(screenToScene(viewRef.current, screen))
        setGhost(near ? near.point : null)
        setCursor(near ? 'copy' : 'default')
        return
      }
      if (ghost) setGhost(null)
      setCursor(s.subTool !== null ? (hitAt(screen).kind === 'empty' ? 'default' : 'pointer') : cursorFor(hitAt(screen)))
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
          ? resizePathFrom(d.original, delta, d.objects)
          : d.kind === 'rotate'
            ? rotatePathFrom(d.original, d.center, Math.atan2(p.y - d.center.y, p.x - d.center.x) - d.startAngle, e.shiftKey)
            : d.kind === 'point'
            ? moveAnchor(d.pathId, d.index, { x: d.from.x + delta.x, y: d.from.y + delta.y })
            : moveHandle(d.pathId, d.index, d.which, { x: d.from.x + delta.x, y: d.from.y + delta.y }, d.breakPair)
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

  /** Arrow keys on a focused point move it by 1 unit, 10 with Shift; each press is one undo step. */
  const onPointKey = (e: ReactKeyboardEvent, index: number) => {
    const step = e.shiftKey ? 10 : 1
    const d = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } }[e.key]
    const a = selected?.source?.anchors[index]
    if (!d || !selected || !a) return
    e.preventDefault()
    e.stopPropagation()
    store.getState().edit(moveAnchor(selected.id, index, { x: a.p.x + d.x, y: a.p.y + d.y }))
  }

  const anchors = selected?.source?.anchors ?? []
  const pointIndex = selectedPoint && selectedPoint.pathId === selected?.id ? selectedPoint.index : null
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
              tabIndex={0}
              role="button"
              aria-label={`Path ${pathNumber}: arrow keys move it, Shift for bigger steps`}
              onKeyDown={onBoxKey}
            />
            <rect className="dm-box__corner" data-testid="resize-handle" x={br.x - CORNER_PX / 2} y={br.y - CORNER_PX / 2} width={CORNER_PX} height={CORNER_PX} />
          </g>
          {subTool === 'addPoint' && ghost ? (
            <image
              href={addPointHover}
              data-testid="add-point-ghost"
              x={sceneToScreen(view, ghost).x - 9}
              y={sceneToScreen(view, ghost).y - 9}
              width={18}
              height={18}
            />
          ) : null}
          {anchors.map((a, k) => {
            const isSelected = pointIndex === k
            const c = sceneToScreen(view, a.p)
            return (
              <g key={k}>
                {isSelected &&
                  (['in', 'out'] as const).map((which) => {
                    const h = a[which]
                    if (!h) return null
                    const hc = sceneToScreen(view, { x: a.p.x + h.x, y: a.p.y + h.y })
                    return (
                      <g key={which} data-testid={`handle-${which}`}>
                        <line className="dm-handle-line" x1={c.x} y1={c.y} x2={hc.x} y2={hc.y} />
                        <circle className="dm-handle-dot" cx={hc.x} cy={hc.y} r={HANDLE_R} />
                      </g>
                    )
                  })}
                <rect
                  className={isSelected ? 'dm-point dm-point--selected' : 'dm-point'}
                  data-testid={`point-${k}`}
                  x={c.x - POINT_PX / 2}
                  y={c.y - POINT_PX / 2}
                  width={POINT_PX}
                  height={POINT_PX}
                  tabIndex={0}
                  role="button"
                  aria-pressed={isSelected}
                  aria-label={`Point ${k + 1} of ${anchors.length}, ${a.smooth ? 'smooth' : 'corner'}: arrow keys move it`}
                  onFocus={() => store.getState().selectPoint({ pathId: selected?.id ?? '', index: k })}
                  onKeyDown={(e) => onPointKey(e, k)}
                />
              </g>
            )
          })}
        </svg>
      )}
    </div>
  )
}
