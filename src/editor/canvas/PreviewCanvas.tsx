import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react'
import { sceneLapMs } from '../../export/plan'
import { renderScene } from '../../render/renderScene'
import { activeViewFromRow, offsetFrom, rowSize, sceneAt, sceneRect, sceneRow } from '../../store/sceneRow'
import { restTime } from '../ScenePreview'
import { SceneLabel } from './SceneLabel'
import { deleteSceneWithUndo } from '../sceneActions'
import { SceneWave } from './SceneWave'
import { clock, readoutTime, sceneLengthMs } from './timeReadout'
import { PoseCache, pointAt, preparePath } from '../../engine'
import type { ImageStore } from '../../render/imageStore'
import type { Scene } from '../../render/scene'
import { useImageLibrary, useLibraryVersion } from '../imageLibrary'
import { useFontLibrary, useFontVersion, useSceneFonts } from '../fonts/FontContext'
import { advanceTime, timeOnPlay } from '../../render/playback'
import { SAMPLE_IMAGE_ID, loadSampleImage } from '../../app/dev/devScene'
import { removePause } from '../../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import type { PauseSelection } from '../../store/editorStore'
import { sceneDisplayName } from '../../store/editorStore'
import { isTyping } from '../useKeyboard'
import { UI_SCALE, fitInsets, fitMaxScale } from '../uiScale'
import { DrawLayer } from './DrawLayer'
import { PauseMarkers } from './PauseMarkers'
import { PausePopover } from '../panels/PauseCard'
import { DRAFT_ID, draftPath } from '../tools/freehandTool'
import { paintPreview, pausePaths } from './paintPreview'
import { FOOT_SPACE, LABEL_SPACE, ZOOM_STEP, fitView, gridValues, panBy, zoomAt, wheelFactor } from './view'
import { sceneToScreen } from './view'
import type { Box, View } from './view'
import { PLAY_FROM_START, SEEK, isPlayFromStartKey, setPlayhead } from '../playhead'
import { SceneScrub } from './SceneScrub'
import { onScreenRange } from '../../store/lookEdits'
import { objectAt } from '../draw/objectHit'
import { LinesSwitch } from './LinesSwitch'
import { setSceneFocused, useSceneFocused } from '../sceneFocus'
import { hasMotion, useIsPlaying } from '../playback'

export { LABEL_SPACE }


/** A screen position (workspace pixels) for a part drawn inside the UI scale: CSS zoom multiplies its left and top too. */
/** Fit as the editor uses it: the label space and the largest size both follow the UI scale. */
export function fitEditorView(scene: { width: number; height: number }, region: Box): View {
  return fitView(scene, region, LABEL_SPACE * UI_SCALE, fitMaxScale(), FOOT_SPACE * UI_SCALE)
}

/** "Lines" off: every path's line hidden except the ones kept with their own switch. */
export function withKeptLines(scene: Scene, kept: ReadonlySet<string>): Scene {
  return { ...scene, paths: scene.paths.map((p) => (kept.has(p.id) ? { ...p, showLine: true } : { ...p, showLine: false })) }
}

export function unscaled(x: number, y: number): { left: number; top: number } {
  return { left: x / UI_SCALE, top: y / UI_SCALE }
}

/** Puts the sample picture into the store. Swapped out in tests (jsdom cannot decode pictures). */
export type LoadImages = (images: ImageStore) => Promise<void>

export const loadSampleImages: LoadImages = async (images) => {
  images.set(SAMPLE_IMAGE_ID, await loadSampleImage())
}

/** What the workspace tells the screen about the view, so the dot grid can follow it. */
export interface ViewReport {
  view: View
  fit: View
  zoomPercent: number
  /** True when the view is "fit". */
  atFit: boolean
  /** The other scenes on screen (workspace pixels), so the shooting stars stay clear of them too. */
  others?: { left: number; top: number; right: number; bottom: number }[]
}

/** The workspace size when the browser cannot measure it (jsdom): Figma frame 02, 1440 x 1024. */
const FALLBACK_WORKSPACE = { width: 1440, height: 1024 }
/** The free area Fit uses in that window: the window minus the scaled chrome and the 48px breathing room (uiScale.ts). */
export const FALLBACK_REGION: Box = (() => {
  const i = fitInsets()
  return { left: i.side, top: i.top, width: FALLBACK_WORKSPACE.width - 2 * i.side, height: FALLBACK_WORKSPACE.height - i.top - i.bottom }
})()

/** Measures an element's box relative to the workspace. */
function useBoxes(workspaceRef: React.RefObject<HTMLElement>, regionRef: React.RefObject<HTMLElement>) {
  const [region, setRegion] = useState<Box>(FALLBACK_REGION)
  const [size, setSize] = useState(FALLBACK_WORKSPACE)
  useEffect(() => {
    const ws = workspaceRef.current
    const rg = regionRef.current
    if (!ws || !rg || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      const w = ws.getBoundingClientRect()
      const r = rg.getBoundingClientRect()
      if (w.width > 0 && w.height > 0) {
        setSize({ width: w.width, height: w.height })
        setRegion({ left: r.left - w.left, top: r.top - w.top, width: r.width, height: r.height })
      }
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(ws)
    observer.observe(rg)
    return () => observer.disconnect()
  }, [workspaceRef, regionRef])
  return { region, size }
}

export function PreviewCanvas({ loadImages = loadSampleImages, onViewChange }: { loadImages?: LoadImages; onViewChange?: (report: ViewReport) => void }) {
  const storeApi = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const hidden = useEditor((s) => s.hiddenPathIds)
  const linesHidden = useEditor((s) => s.linesHidden)
  const linesKept = useEditor((s) => s.linesKept)
  const editingTextId = useEditor((s) => s.editingTextId)
  const playing = useIsPlaying()
  const motion = useEditor((s) => hasMotion(s.document))
  const selectedPause = useEditor((s) => s.selectedPause)
  // the selected path's line comes on top of the objects, so a new selection redraws the scene
  const selectedPathIds = useEditor((s) => s.selectedPathIds)
  const storedView = useEditor((s) => s.view)
  const draft = useEditor((s) => s.draft)
  // every scene of the project, side by side (Figma 324:6125); the active one is the one being edited
  const slots = useEditor((s) => s.scenes)
  const activeId = useEditor((s) => s.currentSceneId)
  const others = useMemo(() => slots.filter((s) => s.id !== activeId), [slots, activeId])
  const row = useMemo(
    () => sceneRow(slots.map((s) => (s.id === activeId ? { id: s.id, width: scene.width, height: scene.height } : { id: s.id, width: s.document.width, height: s.document.height }))),
    [slots, activeId, scene.width, scene.height],
  )

  const workspaceRef = useRef<HTMLDivElement>(null)
  const regionRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const timeRef = useRef(0)
  const { region, size } = useBoxes(workspaceRef, regionRef)
  // Fit shows every scene: the whole row is fitted, then turned into the active scene's view
  const fit = useMemo(() => activeViewFromRow(row, activeId, fitEditorView(rowSize(row), region)), [row, activeId, region])
  const view: View = storedView ?? fit
  const viewRef = useRef(view)
  viewRef.current = view
  const othersRef = useRef(others)
  othersRef.current = others
  const rowRef = useRef(row)
  rowRef.current = row

  const library = useImageLibrary()
  const images = library.store
  const libraryVersion = useLibraryVersion(library)
  const fontLibrary = useFontLibrary()
  const fontVersion = useFontVersion(fontLibrary)
  // the fonts of every scene on the canvas, not only the active one
  const allFonts = useMemo(() => ({ ...scene, objects: [...scene.objects, ...others.flatMap((s) => s.document.objects)] }), [scene, others])
  useSceneFonts(fontLibrary, allFonts)
  const cache = useMemo(() => new PoseCache(), [scene])
  const [imageVersion, setImageVersion] = useState(0)
  const [spaceDown, setSpaceDown] = useState(false)
  const [panning, setPanning] = useState(false)

  useEffect(() => {
    let alive = true
    loadImages(images)
      .then(() => alive && setImageVersion((v) => v + 1))
      .catch(() => undefined) // a missing picture shows the placeholder
    return () => {
      alive = false
    }
  }, [images, loadImages])

  // Tell the screen where the view is (the dot grid follows it), and where the other scenes are (the shooting stars avoid them).
  useEffect(() => {
    const otherRects = others.flatMap((s) => {
      const r = sceneRect(row, activeId, view, s.id)
      return r ? [{ left: r.left, top: r.top, right: r.left + r.width, bottom: r.top + r.height }] : []
    })
    onViewChange?.({ view, fit, zoomPercent: Math.round(view.scale * 100), atFit: storedView === null, others: otherRects })
  }, [view, fit, storedView, onViewChange, others, row, activeId])

  const draw = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = window.devicePixelRatio || 1
    const { document, hiddenPathIds, draft: drawing, selectedPause: pause, currentSceneId, selectedPathIds, linesHidden, linesKept, editingTextId } = storeApi.getState()
    const v = viewRef.current
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    // The other scenes: still pictures of where their motion comes to rest, no lines (only the active scene is edited and played)
    for (const slot of othersRef.current) {
      const dx = offsetFrom(rowRef.current, currentSceneId, slot.id) * v.scale
      renderScene(ctx, slot.document, restTime(sceneLapMs(slot.document)), {
        scale: v.scale * ratio,
        origin: { x: (v.x + dx) * ratio, y: v.y * ratio },
        showPaths: false,
        hiddenPathIds: slot.hiddenPathIds,
        images,
      })
    }
    // The line being drawn is drawn as a temporary path on top; the other lines fade to 20% (the store never sees it).
    // "Lines" off: no path lines (the one being drawn still shows)
    // the text being typed into on the canvas is shown by its editor, not drawn twice
    const typing = editingTextId ? { ...document, objects: document.objects.filter((o) => o.id !== editingTextId) } : document
    // a path whose own switch is on keeps its line while the rest are hidden (James, 2026-12-04)
    const lined = linesHidden ? withKeptLines(typing, linesKept) : typing
    const scene = drawing ? { ...lined, paths: [draftPath(drawing), ...lined.paths] } : lined
    paintPreview(ctx, {
      scene,
      focusPathId: drawing ? DRAFT_ID : undefined,
      t: timeRef.current,
      hiddenPathIds,
      selectedPause: pause,
      selectedPathIds,
      scale: v.scale,
      origin: { x: v.x, y: v.y },
      pixelRatio: ratio,
      images,
      cache,
    })
  }, [storeApi, images, cache])

  // Size the canvas to the workspace, then draw again whenever something the picture depends on changes.
  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas) {
      const ratio = window.devicePixelRatio || 1
      canvas.width = Math.round(size.width * ratio)
      canvas.height = Math.round(size.height * ratio)
    }
    draw()
  }, [draw, size.width, size.height, view.scale, view.x, view.y, scene, hidden, imageVersion, libraryVersion, fontVersion, draft, selectedPause, selectedPathIds, others, row, linesHidden, linesKept, editingTextId])

  // Pressing Play on a finished scene starts it again.
  useEffect(() => {
    if (playing) timeRef.current = timeOnPlay(storeApi.getState().document, timeRef.current)
  }, [playing, storeApi])

  // The time readout (Figma 317:9603) shows whole seconds, so it only renders again when the second on show changes.
  const [shownMs, setShownMs] = useState(0)
  const showTime = useCallback(() => {
    setPlayhead(timeRef.current)
    const st = storeApi.getState()
    const t = readoutTime(st.document, timeRef.current, st.hiddenPathIds)
    setShownMs((was) => (clock(was) === clock(t) ? was : t))
  }, [storeApi])

  // The frame loop. Time lives in a ref, not in the store: it changes every frame.
  useEffect(() => {
    if (!playing) return
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      timeRef.current = advanceTime(timeRef.current, now - last, true)
      last = now
      draw()
      showTime()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, draw, showTime])
  // Play from start (the round arrow, Home or \\): back to 0 and playing, whether it was playing or paused
  useEffect(() => {
    const onStart = () => {
      if (!hasMotion(storeApi.getState().document)) return
      timeRef.current = 0
      draw()
      showTime()
      storeApi.getState().setPlaying(true)
    }
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : document.body
      if (e.repeat || isTyping(target as never) || !isPlayFromStartKey(e)) return
      e.preventDefault()
      onStart()
    }
    window.addEventListener(PLAY_FROM_START, onStart)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener(PLAY_FROM_START, onStart)
      window.removeEventListener('keydown', onKey)
    }
  }, [storeApi, draw, showTime])
  // nothing to animate: the clock rests at 00:00
  useEffect(() => {
    if (!motion) {
      timeRef.current = 0
      showTime()
    }
  }, [motion, showTime])

  // a change of speed, feel or pauses (or another scene) shows straight away
  useEffect(() => showTime(), [scene, hidden, showTime])
  const lengthMs = useMemo(() => sceneLengthMs(scene, hidden), [scene, hidden])

  // the line along the top of the scene: jump to a moment (playback pauses while you drag)
  const seek = useCallback(
    (ms: number, pause = true) => {
      if (pause) storeApi.getState().setPlaying(false)
      timeRef.current = Math.max(0, ms)
      draw()
      showTime()
    },
    [storeApi, draw, showTime],
  )
  // a click on a row in the Paths or Layers list brings the scene to a moment when it is on screen
  useEffect(() => {
    const onSeek = (e: Event) => {
      const d = (e as CustomEvent<{ ms: number; pause?: boolean }>).detail
      if (d && Number.isFinite(d.ms)) seek(d.ms, d.pause === true)
    }
    window.addEventListener(SEEK, onSeek)
    return () => window.removeEventListener(SEEK, onSeek)
  }, [seek])
  const nowOf = useCallback((playhead: number) => readoutTime(scene, playhead, hidden), [scene, hidden])
  const selectedObjectId = useEditor((s) => s.selectedObjectId)
  const marks = useMemo(() => {
    const o = selectedObjectId ? scene.objects.find((x) => x.id === selectedObjectId) : undefined
    if (!o || lengthMs <= 0) return undefined
    const r = onScreenRange(o.look, lengthMs / 1000)
    return { start: r.start * 1000, end: r.end * 1000 }
  }, [selectedObjectId, scene, lengthMs])

  /** The preview's current moment, so a click can find the object under the pointer. */
  const getTime = useCallback(() => timeRef.current, [])

  const setView = useCallback((next: View | null) => storeApi.getState().setView(next), [storeApi])

  // Wheel and pinch: Cmd or Ctrl zooms around the pointer (a pinch on a trackpad arrives as Ctrl + wheel); a plain scroll pans.
  useEffect(() => {
    const el = workspaceRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) {
        setView(zoomAt(viewRef.current, wheelFactor(e.deltaY), { x: e.clientX - rect.left, y: e.clientY - rect.top }))
      } else {
        setView(panBy(viewRef.current, -e.deltaX, -e.deltaY))
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [setView])

  // Keyboard: Cmd or Ctrl + plus, minus and 0. Space held is the hand tool; tapping Space (no drag) plays or pauses.
  useEffect(() => {
    let dragged = false
    const centre = () => ({ x: region.left + region.width / 2, y: region.top + region.height / 2 })
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : document.body
      if (isTyping(target as never)) return
      if (e.metaKey || e.ctrlKey) {
        if (e.key === '+' || e.key === '=') {
          e.preventDefault()
          setView(zoomAt(viewRef.current, ZOOM_STEP, centre()))
        } else if (e.key === '-' || e.key === '_') {
          e.preventDefault()
          setView(zoomAt(viewRef.current, 1 / ZOOM_STEP, centre()))
        } else if (e.key === '0') {
          e.preventDefault()
          setView(null)
        }
        return
      }
      if (e.key === ' ' && !e.repeat && !isSpaceUser(target)) {
        e.preventDefault()
        dragged = false
        setSpaceDown(true)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== ' ') return
      setSpaceDown((was) => {
        if (was && !dragged) {
          const state = storeApi.getState()
          state.setPlaying(!state.playing)
        }
        return false
      })
    }
    const onDragged = () => {
      dragged = true
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('dm-workspace-panned', onDragged)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('dm-workspace-panned', onDragged)
    }
  }, [region.left, region.top, region.width, region.height, setView, storeApi])

  // Space + drag (or the middle button) pans.
  const onMouseDown = (e: ReactMouseEvent) => {
    if (!(spaceDown && e.button === 0) && e.button !== 1) return
    e.preventDefault()
    setPanning(true)
    let last = { x: e.clientX, y: e.clientY }
    const onMove = (m: MouseEvent) => {
      setView(panBy(viewRef.current, m.clientX - last.x, m.clientY - last.y))
      last = { x: m.clientX, y: m.clientY }
      window.dispatchEvent(new Event('dm-workspace-panned'))
    }
    const onUp = () => {
      setPanning(false)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  // A press anywhere on another scene makes it the active one; the press goes no further (no tool acts on it).
  const onPickScene = (e: ReactPointerEvent) => {
    if (e.button !== 0 || spaceDown) return
    const box = workspaceRef.current?.getBoundingClientRect()
    if (!box) return
    const hit = sceneAt(row, activeId, view, { x: e.clientX - box.left, y: e.clientY - box.top })
    if (!hit || hit === activeId) return
    const target = e.target instanceof Element ? e.target : null
    // the controls on the canvas keep their own clicks
    if (target?.closest('.dm-marker-wrap, .dm-zoom, .dm-pause-popover, .dm-stage__label')) return
    e.preventDefault()
    e.stopPropagation()
    // the object pressed is selected straight away, not the scene first (James, 2026-12-02): it is found where the still
    // picture showed it, at the scene's resting moment
    const rect = sceneRect(row, activeId, view, hit)
    const slot = slots.find((s) => s.id === hit)
    storeApi.getState().switchScene(hit)
    setSceneFocused(true)
    if (!rect || !slot) return
    const k = rect.width / slot.document.width
    const at = { x: (e.clientX - box.left - rect.left) / k, y: (e.clientY - box.top - rect.top) / k }
    const state = storeApi.getState()
    const object = objectAt(state.document, restTime(sceneLapMs(state.document)), at, state.hiddenPathIds)
    if (object) state.selectObject(object.objectId)
  }
  const activeRect = sceneRect(row, activeId, view, activeId)
  // anything selected in the scene selects the scene too (the Paths list, a shortcut, the menus)
  const sceneFocused = useSceneFocused()
  // a blank scene, in the Move tool and not drawing: how to start shows on it
  const anythingSelected = useEditor((s) => s.selectedPathId !== null || s.selectedObjectId !== null || s.selectedPathIds.length > 0)
  useEffect(() => {
    if (anythingSelected) setSceneFocused(true)
  }, [anythingSelected])

  // A click on a marker only selects it (James, 2026-11-25). Its x badge removes it, as one undo step.
  const onActivate = (selection: PauseSelection) => storeApi.getState().selectPause(selection)
  const onRemove = (selection: PauseSelection) => {
    const state = storeApi.getState()
    const was = state.selectedPause
    state.edit(removePause(selection.pathId, selection.index))
    // The selection stays on the same marker; removing the selected one clears it.
    if (!was || was.pathId !== selection.pathId) return
    if (was.index === selection.index) state.selectPause(null)
    else if (was.index > selection.index) state.selectPause({ pathId: was.pathId, index: was.index - 1 })
  }

  // The pause point popover sits under the selected marker (Figma 262:4654). It needs the marker on screen.
  const closePopover = useCallback(() => storeApi.getState().selectPause(null), [storeApi])
  const popoverPath = selectedPause ? scene.paths.find((p) => p.id === selectedPause.pathId) : undefined
  const popoverPause = selectedPause && popoverPath ? popoverPath.pauses[selectedPause.index] : undefined
  const popover =
    selectedPause && popoverPath && popoverPause && !hidden.has(popoverPath.id) && popoverPath.showLine !== false && popoverPath.points.length >= 2
      ? { ...selectedPause, marker: sceneToScreen(view, pointAt(preparePath(popoverPath.points), popoverPause.at)) }
      : null

  const className = ['dm-workspace', spaceDown ? 'dm-workspace--hand' : '', panning ? 'dm-workspace--panning' : ''].filter(Boolean).join(' ')

  return (
    // A click on empty space clears the pause selection: the drawing surface (DrawLayer) does that on pointer down. There is no
    // click handler here, because a click that starts on the canvas can end on a marker that has just appeared under the pointer.
    <div className={className} ref={workspaceRef} onMouseDown={onMouseDown} onPointerDownCapture={onPickScene}>
      {/* Where "fit" puts the scene: the free area between the bars. It has no size of its own on screen. */}
      <div className="dm-fit-region" ref={regionRef} aria-hidden="true" />
      <canvas ref={canvasRef} className="dm-workspace__canvas" style={{ width: size.width, height: size.height }} aria-label="Your scene" role="img" />
      {/* The active scene's 1 px purple outline (Figma 324:8045), 4 px outside it; it never takes a click */}
      {activeRect && sceneFocused ? <div className="dm-stage__ring" aria-hidden="true" style={{ left: activeRect.left - 4, top: activeRect.top - 4, width: activeRect.width + 8, height: activeRect.height + 8 }} /> : null}
      {/* a new scene arrives with the centre wave (distortion-waves) */}
      {/* the wave as a new scene lands (James, 2 Dec: always, not only with the AI) */}
      <SceneWave rect={activeRect} count={slots.length} />
      {slots.map((s, i) => {
        const r = sceneRect(row, activeId, view, s.id)
        if (!r) return null
        return <SceneLabel key={s.id} id={s.id} name={sceneDisplayName(s.name, i)} active={s.id === activeId && sceneFocused} style={unscaled(r.left, r.top - LABEL_SPACE * UI_SCALE)} onPick={() => {
          storeApi.getState().switchScene(s.id)
          setSceneFocused(true)
        }} onRename={(name) => storeApi.getState().renameScene(s.id, name)} onDelete={() => deleteSceneWithUndo(storeApi, s.id, sceneDisplayName(s.name, i))} />
      })}
      {/* Under the active scene, like a player (James, 2026-12-04, Figma "Room to breathe" option B): the line to jump to a
          moment, then the time so far under its left end and the scene's length under its right end. Never in an export. */}
      {activeRect ? (
        <SceneScrub
          idle={!motion}
          style={unscaled(activeRect.left, activeRect.top + activeRect.height + 16 * UI_SCALE)}
          width={activeRect.width / UI_SCALE}
          nowOf={nowOf}
          lengthMs={lengthMs}
          marks={marks}
          onSeek={seek}
        />
      ) : null}
      {activeRect ? (
        <div className="dm-clock" style={{ ...unscaled(activeRect.left, activeRect.top + activeRect.height + 28 * UI_SCALE), width: activeRect.width / UI_SCALE }} role="timer" aria-label={`${clock(shownMs)} of ${clock(lengthMs)}`}>
          <span className="dm-clock__now">
            {playing ? <span className="dm-readout__dot" aria-hidden="true" /> : null}
            {clock(shownMs)}
          </span>
          <span className="dm-clock__total">{clock(lengthMs)}</span>
        </div>
      ) : null}
      <DrawLayer view={view} spaceDown={spaceDown} getTime={getTime} />
      {linesHidden && linesKept.size === 0 ? null : <PauseMarkers scene={linesHidden ? withKeptLines(scene, linesKept) : scene} hiddenPathIds={hidden} view={view} width={size.width} height={size.height} selected={selectedPause} onActivate={onActivate} onRemove={onRemove} onlyPathIds={pausePaths(selectedPathIds, selectedPause)} />}
      {popover ? (
        <PausePopover
          key={`${popover.pathId}:${popover.index}`}
          pathId={popover.pathId}
          pauseIndex={popover.index}
          marker={popover.marker}
          workspaceWidth={size.width}
          scale={UI_SCALE}
          onClose={closePopover}
        />
      ) : null}
      <div className="dm-zoom" onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
        <output className="dm-zoom__level" aria-label="Zoom level" data-scale={view.scale}>
          {Math.round(view.scale * 100)}%
        </output>
        <button type="button" className="dm-zoom__fit" aria-label="Fit the scene in the window" disabled={storedView === null} onClick={() => setView(null)}>
          Fit
        </button>
        <LinesSwitch />
      </div>
    </div>
  )
}

/** A focused button, link, list or slider handles Space by itself. */
function isSpaceUser(target: Element): boolean {
  const tag = target.tagName.toUpperCase()
  const role = target.getAttribute('role') ?? ''
  const type = ((target as HTMLInputElement).type ?? '').toLowerCase()
  return ['BUTTON', 'A', 'SELECT', 'SUMMARY'].includes(tag) || ['button', 'switch', 'radio', 'checkbox', 'slider', 'tab', 'menuitem'].includes(role) || (tag === 'INPUT' && type !== '')
}

export { gridValues }
