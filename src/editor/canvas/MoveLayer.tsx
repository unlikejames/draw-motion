import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react'
import type { Path, Point } from '../../engine'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { HIT_PX, hitTest, selectionBox } from '../draw/hitTest'
import { objectAt } from '../draw/objectHit'
import type { Hit } from '../draw/hitTest'
import { movePathFrom, resizePathFrom, rotatePathFrom, stretchPathFrom } from '../draw/transformPath'
import { moveGroupFrom, resizeGroupFrom, rotateGroupFrom, stretchGroupFrom } from '../draw/groupTransform'
import { pathsInRect, rectFrom } from '../draw/marquee'
import type { SceneEdit } from '../../store/documentEdits'
import { objectBox, objectBoxHit, resizeObjectFrom, rotateObjectFrom } from '../draw/objectBox'
import type { OrientedBox } from '../draw/transformPath'
import { BOX_PAD_PX } from '../draw/hitTest'
import { objectNames } from '../objectLabel'
import { selectionInk } from '../colour'
import type { BoxCorner, BoxSide, Bounds } from '../draw/transformPath'
import type { MotionObject } from '../../render/scene'
import { nearestOnPolyline } from '../draw/bezier'
import { addPause } from '../../store/documentEdits'
import { sceneToScreen, screenToScene } from './view'
import pauseMarker from '../assets/figma/pause-marker.svg'
import { UI_SCALE } from '../uiScale'
import type { View } from './view'
import { ContextMenu } from './ContextMenu'
import type { MenuItem } from './ContextMenu'
import { canvasMenu } from './canvasMenu'
import { useImageLibrary } from '../imageLibrary'
import { IMAGE_TYPES, WRONG_FILE, fileProblem } from '../panels/AddTiles'
import { freeObjectId, newImageObject } from '../../store/objectEdits'
import { addOnTheSpotAt } from '../objectActions'
import { setSceneFocused } from '../sceneFocus'
import { childAt, childBox, setChildFocus, useChildFocus } from '../groupFocus'
import { TextEditor } from './TextEditor'

/** A drag only starts after the pointer moved this far (screen pixels), so a click never moves anything. */
export const DRAG_START_PX = 3
/** The corner handles of the box (James, 2026-11-27; 7 x 7 in Figma 03, then 3 x 3): 6 x 6 screen pixels, square, black. */
export const CORNER_PX = 6
export const CORNER_RADIUS = 0
/** The box itself (Figma 03 "Selection" 18:5177, 2026-11-25): square corners; each handle is centred on its corner. */
export const BOX_RADIUS = 0

/** What a drag acts on: one path, or (group) every selected path as they were when the drag began. */
interface Target {
  originals: Path[]
  group: boolean
  start: Point
  startScreen: Point
  started: boolean
}

type Drag =
  /** `thenSelect`: a press on an object inside the selected path's box drags the path; a click that never moved picks it */
  | ({ kind: 'move'; thenSelect?: string } & Target)
  | ({ kind: 'resize'; objects: MotionObject[]; corner: BoxCorner; around?: Bounds } & Target)
  | ({ kind: 'rotate'; center: Point; startAngle: number } & Target)
  | ({ kind: 'stretch'; side: BoxSide; around?: Bounds } & Target)
  /** A selected object's box (task 7): a corner resizes it, just outside a corner rotates it. `resume`: play again after. */
  | { kind: 'objectResize'; original: MotionObject; box: OrientedBox; pad: number; resume: boolean; startScreen: Point; started: boolean }
  | { kind: 'objectRotate'; original: MotionObject; center: Point; startAngle: number; resume: boolean; startScreen: Point; started: boolean }
  /** The selection rectangle, drawn from an empty spot. With Shift it adds to `base`. */
  | { kind: 'marquee'; additive: boolean; base: readonly string[]; startScreen: Point; started: boolean }

/** The selection rectangle on screen (James, 2026-11-25: thin black outline, light grey fill). */
export interface Marquee {
  a: Point
  b: Point
}

/** The edit for a drag of `delta` (scene units) with the pointer at `p`. */
function dragEdit(d: Exclude<Drag, { kind: 'marquee' | 'objectResize' | 'objectRotate' }>, delta: Point, p: Point, snap: boolean): SceneEdit {
  const one = d.originals[0] as Path
  if (d.kind === 'move') return d.group ? moveGroupFrom(d.originals, delta) : movePathFrom(one, delta)
  if (d.kind === 'resize') return d.group ? resizeGroupFrom(d.originals, delta, d.objects, d.corner, d.around) : resizePathFrom(one, delta, d.objects, d.corner)
  if (d.kind === 'stretch') return d.group ? stretchGroupFrom(d.originals, delta, d.side, d.around) : stretchPathFrom(one, delta, d.side)
  const turnBy = Math.atan2(p.y - d.center.y, p.x - d.center.x) - d.startAngle
  return d.group ? rotateGroupFrom(d.originals, d.center, turnBy, snap) : rotatePathFrom(one, d.center, turnBy, snap)
}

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
 * editable points (James, 2026-11-25). Several paths (James, 2026-11-25): drag on an empty spot to draw a selection rectangle
 * (every path it touches is selected; Shift adds), Shift-click a line or object to add or remove its path; two or more share
 * one plain box and every drag acts on all of them. The box and its corner are drawn here, in screen pixels, so they keep their size at
 * every zoom. They are never part of an export.
 */
export function MoveLayer({ view, spaceDown, getTime = () => 0 }: { view: View; spaceDown: boolean; getTime?: () => number }) {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const selectedPathIds = useEditor((s) => s.selectedPathIds)
  const hidden = useEditor((s) => s.hiddenPathIds)
  const drag = useRef<Drag | null>(null)
  const [cursor, setCursor] = useState('default')
  const [marquee, setMarquee] = useState<Marquee | null>(null)
  const pauseMode = useEditor((s) => s.subTool === 'pausePoint')
  // Pause mode: the faded marker that follows the pointer along the selected path (Figma 278:9902), in scene units
  const [ghost, setGhost] = useState<Point | null>(null)
  const viewRef = useRef(view)
  viewRef.current = view
  const selectedObjectId = useEditor((s) => s.selectedObjectId)
  const playing = useEditor((s) => s.playing)
  // A selected object moves with the preview: its box is drawn again every frame while it plays.
  const [, setFrame] = useState(0)
  useEffect(() => {
    if (selectedObjectId === null || !playing) return
    let id = 0
    const tick = () => {
      setFrame((n) => n + 1)
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [selectedObjectId, playing])

  const selected = scene.paths.filter((p) => selectedPathIds.includes(p.id) && !hidden.has(p.id))
  const isGroup = selectedPathIds.length > 1
  const box = selectedObjectId !== null ? objectBox(scene, selectedObjectId, getTime(), view.scale) : selectionBox(scene, selectedPathIds, hidden, view.scale, getTime())

  const local = (e: ReactPointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const hitAt = (screen: Point): Hit => {
    const s = store.getState()
    // With an object selected only its own box shows, so the path's box handles are not there to hit.
    const own = s.selectedObjectId === null
    return hitTest(screenToScene(viewRef.current, screen), {
      scene: s.document,
      selectedPathId: own ? s.selectedPathId : null,
      selectedPathIds: own ? s.selectedPathIds : [],
      hiddenPathIds: s.hiddenPathIds,
      zoom: viewRef.current.scale,
      t: getTime(),
    })
  }

  /**
   * A press on the selected object's box: a corner starts a resize, the ring outside a corner a rotate, inside keeps it
   * selected. The preview holds still until the button is let go. False when the press is not on the box.
   */
  const objectGrab = (e: ReactPointerEvent, at: Point): boolean => {
    const s = store.getState()
    const id = s.selectedObjectId
    const original = s.document.objects.find((o) => o.id === id)
    const zoom = viewRef.current.scale
    const b = id ? objectBox(s.document, id, getTime(), zoom) : null
    const hit = b ? objectBoxHit(at, b, zoom) : null
    if (!original || !b || !hit) return false
    if (hit.kind === 'inside') {
      // an object on the spot is moved by dragging it (its one-point path goes with it)
      const path = s.document.paths.find((p) => p.id === original.pathId)
      if (path?.spot) startSpotMove(e, path, at)
      return true
    }
    const resume = s.playing
    if (resume) s.setPlaying(false)
    const startScreen = local(e)
    drag.current =
      hit.kind === 'corner'
        ? { kind: 'objectResize', original, box: b, pad: BOX_PAD_PX / (zoom > 0 ? zoom : 1), resume, startScreen, started: false }
        : { kind: 'objectRotate', original, center: b.center, startAngle: Math.atan2(at.y - b.center.y, at.x - b.center.x), resume, startScreen, started: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    return true
  }

  /** A drag that moves an object on the spot: the same move as a path's, on its one-point path. */
  const startSpotMove = (e: ReactPointerEvent, path: Path, at: Point) => {
    drag.current = { kind: 'move', originals: [path], group: false, start: at, startScreen: local(e), started: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0 || spaceDown) return
    let pendingObject: string | undefined
    e.stopPropagation()
    const screen = local(e)
    const s = store.getState()
    const at = screenToScene(viewRef.current, screen)
    if (s.selectedObjectId !== null && !e.shiftKey && objectGrab(e, at)) return
    const hit = hitAt(screen)
    // An object draws over the lines and boxes, so a press on it selects it (Shift adds or removes its path). Not an undo
    // step. Clicks in the panels and bars never reach this layer.
    if ((hit.kind === 'empty' || hit.kind === 'line' || hit.kind === 'box') && s.subTool === null) {
      const object = objectAt(s.document, getTime(), at, s.hiddenPathIds)
      // The selection drags first (James, 3 Dec, as in Figma and Keynote): with a path selected, a press inside its box or
      // on its line moves the path even over an object; a click that never moves still picks the object.
      const onSelection =
        object !== null &&
        s.selectedObjectId === null &&
        !e.shiftKey &&
        s.selectedPathIds.length > 0 &&
        (hit.kind === 'box' || (hit.kind === 'line' && s.selectedPathIds.includes(hit.pathId)))
      if (object && onSelection) pendingObject = object.objectId
      else if (object) {
        // a single press picks the whole group again (double-click goes inside)
        setChildFocus(null)
        if (e.shiftKey) s.toggleSelectPath(object.pathId)
        else {
          s.selectObject(object.objectId)
          const path = s.document.paths.find((p) => p.id === object.pathId)
          if (path?.spot) startSpotMove(e, path, at)
        }
        return
      }
    }
    if (hit.kind === 'empty') {
      if (s.subTool !== null) {
        s.selectPath(null)
        return
      }
      // Empty scene or workspace: unselects at once (not with Shift); a drag then draws the selection rectangle.
      if (!e.shiftKey) s.selectPath(null)
      // outside the scene nothing is selected, not even the scene (James, 2026-12-02)
      if (!e.shiftKey) setSceneFocused(at.x >= 0 && at.y >= 0 && at.x <= s.document.width && at.y <= s.document.height)
      drag.current = { kind: 'marquee', additive: e.shiftKey, base: e.shiftKey ? s.selectedPathIds : [], startScreen: screen, started: false }
      e.currentTarget.setPointerCapture?.(e.pointerId)
      return
    }
    if (hit.kind === 'line' && e.shiftKey) {
      s.toggleSelectPath(hit.pathId)
      return
    }
    if (hit.kind === 'line' && (s.selectedObjectId !== null || !s.selectedPathIds.includes(hit.pathId))) {
      s.selectPath(hit.pathId)
      return
    }
    const group = s.selectedPathIds.length > 1
    const originals = s.document.paths.filter((p) => s.selectedPathIds.includes(p.id) && !s.hiddenPathIds.has(p.id))
    const path = originals[0]
    if (!path) return
    const start = screenToScene(viewRef.current, screen)
    // A sub-tool is on (one path only): a click does its job; nothing is dragged.
    if (s.subTool !== null && !group) {
      runSubTool(s.subTool, path, start)
      return
    }
    s.selectPause(null)
    const target = { originals, group, start, startScreen: screen, started: false }
    // a group's box holds its objects as drawn now (James, 4 Dec): its corners and edges resize and stretch round that box
    const gb = group ? selectionBox(s.document, s.selectedPathIds, s.hiddenPathIds, viewRef.current.scale, getTime()) : null
    const around: Bounds | undefined = gb ? { left: gb.center.x - gb.hw, top: gb.center.y - gb.hh, right: gb.center.x + gb.hw, bottom: gb.center.y + gb.hh } : undefined
    if (hit.kind === 'corner') {
      const ids = new Set(originals.map((p) => p.id))
      const objects = s.document.objects.filter((o) => ids.has(o.pathId))
      drag.current = { kind: 'resize', objects, corner: hit.corner, around, ...target }
    } else if (hit.kind === 'edge') {
      drag.current = { kind: 'stretch', side: hit.side, around, ...target }
    } else if (hit.kind === 'rotate') {
      const b = selectionBox(s.document, s.selectedPathIds, s.hiddenPathIds, viewRef.current.scale, getTime())
      if (!b) return
      const startAngle = Math.atan2(start.y - b.center.y, start.x - b.center.x)
      drag.current = { kind: 'rotate', center: b.center, startAngle, ...target }
    } else {
      drag.current = pendingObject ? { kind: 'move', thenSelect: pendingObject, ...target } : { kind: 'move', ...target }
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
      if (s.selectedObjectId !== null) {
        const zoom = viewRef.current.scale
        const b = objectBox(s.document, s.selectedObjectId, getTime(), zoom)
        const oh = b ? objectBoxHit(screenToScene(viewRef.current, screen), b, zoom) : null
        if (oh) {
          setCursor(oh.kind === 'corner' ? cursorFor({ kind: 'corner', pathId: '', corner: oh.corner }) : oh.kind === 'rotate' ? ROTATE_CURSOR : 'default')
          return
        }
      }
      setCursor(cursorFor(hitAt(screen)))
      return
    }
    if (!d.started) {
      if (Math.hypot(screen.x - d.startScreen.x, screen.y - d.startScreen.y) < DRAG_START_PX) return
      d.started = true
      if (d.kind !== 'marquee') store.getState().beginGesture()
    }
    if (d.kind === 'marquee') {
      setMarquee({ a: d.startScreen, b: screen })
      return
    }
    const p = screenToScene(viewRef.current, screen)
    if (d.kind === 'objectResize') {
      store.getState().edit(resizeObjectFrom(d.original, d.box, p, d.pad, e.shiftKey))
      return
    }
    if (d.kind === 'objectRotate') {
      store.getState().edit(rotateObjectFrom(d.original, Math.atan2(p.y - d.center.y, p.x - d.center.x) - d.startAngle, e.shiftKey))
      return
    }
    let delta = { x: p.x - d.start.x, y: p.y - d.start.y }
    // Shift keeps a move flat or upright (James, 2026-12-02)
    if (d.kind === 'move' && e.shiftKey) delta = Math.abs(delta.x) >= Math.abs(delta.y) ? { x: delta.x, y: 0 } : { x: 0, y: delta.y }
    store.getState().edit(dragEdit(d, delta, p, e.shiftKey))
  }

  const end = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d) return
    drag.current = null
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    if (d.kind === 'marquee') {
      const s = store.getState()
      setMarquee(null)
      if (!d.started) return
      const v = viewRef.current
      const rect = rectFrom(screenToScene(v, d.startScreen), screenToScene(v, local(e)))
      const touched = pathsInRect(s.document, rect, s.hiddenPathIds)
      s.selectPaths(d.additive ? [...d.base, ...touched] : touched)
      return
    }
    if (d.started) store.getState().endGesture()
    else if (d.kind === 'move' && d.thenSelect) store.getState().selectObject(d.thenSelect)
    if ((d.kind === 'objectResize' || d.kind === 'objectRotate') && d.resume) store.getState().setPlaying(true)
  }

  /** Arrow keys on the focused box move the path by 1 unit, 10 with Shift; each press is one undo step. */
  const onBoxKey = (e: ReactKeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1
    const d = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } }[e.key]
    const one = selected[0]
    if (!d || !one || selectedObjectId !== null) return
    e.preventDefault()
    e.stopPropagation()
    store.getState().edit(isGroup ? moveGroupFrom(selected, d) : movePathFrom(one, d))
  }

  // The right-click menu (Figma 510:9269), at the pointer, for what is under it
  const library = useImageLibrary()
  const [menu, setMenu] = useState<{ screen: Point; items: MenuItem[] } | null>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const imageAt = useRef<Point>({ x: 0, y: 0 })
  const closeMenu = useRef(() => setMenu(null)).current
  const onContextMenu = (e: ReactMouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (spaceDown || drag.current) return
    const r = e.currentTarget.getBoundingClientRect()
    const screen = { x: e.clientX - r.left, y: e.clientY - r.top }
    const at = screenToScene(viewRef.current, screen)
    const s = store.getState()
    if (s.subTool !== null) s.setSubTool(null)
    const object = objectAt(s.document, getTime(), at, s.hiddenPathIds)
    if (object) {
      const inSelection = s.selectedPathIds.length > 1 && s.selectedPathIds.includes(object.pathId)
      if (!inSelection && s.selectedObjectId !== object.objectId) s.selectObject(object.objectId)
    } else {
      const hit = hitAt(screen)
      if (hit.kind === 'line' || hit.kind === 'corner' || hit.kind === 'edge' || hit.kind === 'rotate') return
      if (!(hit.kind === 'box' && s.selectedPathIds.length > 1)) s.selectPath(null)
    }
    setMenu({
      screen,
      items: canvasMenu(store, at, (p) => {
        imageAt.current = p
        imageInput.current?.click()
      }),
    })
  }
  const onImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const problem = fileProblem(file)
    if (problem) {
      store.getState().showToast('error', problem)
      return
    }
    try {
      const imageId = await library.addFile(file)
      const entry = library.store.get(imageId)
      const scene = store.getState().document
      addOnTheSpotAt(store, newImageObject(scene, '', freeObjectId(scene), { imageId, width: entry?.width ?? 1, height: entry?.height ?? 1, fileName: file.name }), imageAt.current)
    } catch {
      store.getState().showToast('error', WRONG_FILE)
    }
  }

  // Double-click on a text types into it in place (James, 2 Dec)
  const [typingId, setTypingId] = useState<string | null>(null)
  // Double-click on a group picks the object under the pointer inside it (Esc or Shift+Enter goes back to the group)
  const onDoubleClick = (e: ReactMouseEvent) => {
    const s = store.getState()
    {
      const r = e.currentTarget.getBoundingClientRect()
      const at = screenToScene(viewRef.current, { x: e.clientX - r.left, y: e.clientY - r.top })
      const hit = objectAt(s.document, getTime(), at, s.hiddenPathIds)
      const words = hit ? s.document.objects.find((o) => o.id === hit.objectId) : undefined
      if (words?.kind === 'text') {
        if (s.selectedObjectId !== words.id) s.selectObject(words.id)
        setTypingId(words.id)
        return
      }
    }
    const group = s.document.objects.find((o) => o.id === s.selectedObjectId)
    if (!group || group.kind !== 'group') return
    const r = e.currentTarget.getBoundingClientRect()
    const at = screenToScene(viewRef.current, { x: e.clientX - r.left, y: e.clientY - r.top })
    const child = childAt(s.document, group, getTime(), at)
    if (child) setChildFocus({ groupId: group.id, childId: child.id })
  }
  const focusNow = useChildFocus()
  const focusGroup = focusNow && focusNow.groupId === selectedObjectId ? scene.objects.find((o) => o.id === focusNow.groupId) : undefined
  const cbox = focusGroup && focusNow ? childBox(scene, focusGroup, focusNow.childId, getTime()) : null
  const cc = cbox ? sceneToScreen(view, cbox.center) : null

  const typingObject = typingId !== null && typingId === selectedObjectId ? scene.objects.find((o) => o.id === typingId) : undefined
  const typing = typingObject?.kind === 'text' ? typingObject : undefined
  const first = selected[0]
  const objectName = selectedObjectId !== null ? (objectNames(scene.objects).get(selectedObjectId) ?? 'Object') : ''
  const boxLabel = selectedObjectId !== null
    ? `${objectName}: plus and minus make it bigger or smaller, [ and ] turn it`
    : isGroup
    ? `${selectedPathIds.length} paths selected: arrow keys move them, Shift for bigger steps`
    : `Path ${first ? scene.paths.indexOf(first) + 1 : 0}: arrow keys move it, Shift for bigger steps`
  const band = marquee ? { left: Math.min(marquee.a.x, marquee.b.x), top: Math.min(marquee.a.y, marquee.b.y), width: Math.abs(marquee.b.x - marquee.a.x), height: Math.abs(marquee.b.y - marquee.a.y) } : null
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
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
    >
      {typing && c && box ? <TextEditor object={typing} center={c} angle={box.angle} scale={view.scale} onDone={() => setTypingId(null)} /> : null}
      {tl && br && !typing && (
        <svg className={selectionInk(scene.background) === 'white' ? 'dm-editmarks dm-editmarks--on-dark' : 'dm-editmarks'} width="100%" height="100%" aria-label={selectedObjectId !== null ? 'Selected object' : isGroup ? 'Selected paths' : 'Selected path'}>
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
              aria-label={boxLabel}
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
      {band ? <div className="dm-marquee" data-testid="marquee" style={band} /> : null}
      {pauseMode && ghost ? <PauseGhost at={sceneToScreen(view, ghost)} /> : null}
      {cbox && cc ? (
        <svg className={selectionInk(scene.background) === 'white' ? 'dm-editmarks dm-editmarks--on-dark' : 'dm-editmarks'} width="100%" height="100%" aria-hidden="true">
          <rect
            className="dm-childbox"
            x={cc.x - cbox.hw * view.scale}
            y={cc.y - cbox.hh * view.scale}
            width={cbox.hw * 2 * view.scale}
            height={cbox.hh * 2 * view.scale}
            transform={cbox.angle !== 0 ? `rotate(${(cbox.angle * 180) / Math.PI} ${cc.x} ${cc.y})` : undefined}
          />
        </svg>
      ) : null}
      {menu ? <ContextMenu at={menu.screen} items={menu.items} onClose={closeMenu} /> : null}
      <input ref={imageInput} className="dm-visually-hidden" type="file" accept={IMAGE_TYPES.join(',')} tabIndex={-1} aria-label="Choose a picture to put on the canvas" onChange={onImageFile} />
    </div>
  )
}
