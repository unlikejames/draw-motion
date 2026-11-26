import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import { PoseCache, pointAt, preparePath } from '../../engine'
import type { ImageStore } from '../../render/imageStore'
import { useImageLibrary, useLibraryVersion } from '../imageLibrary'
import { useFontLibrary, useFontVersion, useSceneFonts } from '../fonts/FontContext'
import { advanceTime, timeOnPlay } from '../../render/playback'
import { SAMPLE_IMAGE_ID, loadSampleImage } from '../../app/dev/devScene'
import { removePause } from '../../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import type { PauseSelection } from '../../store/editorStore'
import { isTyping } from '../useKeyboard'
import { figma } from '../figma'
import { UI_SCALE, fitInsets, fitMaxScale } from '../uiScale'
import { DrawLayer } from './DrawLayer'
import { PauseMarkers } from './PauseMarkers'
import { PausePopover } from '../panels/PauseCard'
import { DRAFT_ID, draftPath } from '../tools/freehandTool'
import { paintPreview } from './paintPreview'
import { LABEL_SPACE, ZOOM_STEP, fitView, gridValues, panBy, zoomAt, wheelFactor } from './view'
import { sceneToScreen } from './view'
import type { Box, View } from './view'

export { LABEL_SPACE }


/** A screen position (workspace pixels) for a part drawn inside the UI scale: CSS zoom multiplies its left and top too. */
/** Fit as the editor uses it: the label space and the largest size both follow the UI scale. */
export function fitEditorView(scene: { width: number; height: number }, region: Box): View {
  return fitView(scene, region, LABEL_SPACE * UI_SCALE, fitMaxScale())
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
  const playing = useEditor((s) => s.playing)
  const selectedPause = useEditor((s) => s.selectedPause)
  const storedView = useEditor((s) => s.view)
  const draft = useEditor((s) => s.draft)
  // the label above the scene shows the scene's name (R8.4)
  const sceneName = useEditor((s) => s.scenes.find((x) => x.id === s.currentSceneId)?.name ?? 'Scene 1')

  const workspaceRef = useRef<HTMLDivElement>(null)
  const regionRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const timeRef = useRef(0)
  const { region, size } = useBoxes(workspaceRef, regionRef)
  const fit = useMemo(() => fitEditorView(scene, region), [scene, region])
  const view: View = storedView ?? fit
  const viewRef = useRef(view)
  viewRef.current = view

  const library = useImageLibrary()
  const images = library.store
  const libraryVersion = useLibraryVersion(library)
  const fontLibrary = useFontLibrary()
  const fontVersion = useFontVersion(fontLibrary)
  useSceneFonts(fontLibrary, scene)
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

  // Tell the screen where the view is (the dot grid follows it).
  useEffect(() => {
    onViewChange?.({ view, fit, zoomPercent: Math.round(view.scale * 100), atFit: storedView === null })
  }, [view, fit, storedView, onViewChange])

  const draw = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = window.devicePixelRatio || 1
    const { document, hiddenPathIds, draft: drawing, selectedPause: pause } = storeApi.getState()
    const v = viewRef.current
    // The line being drawn is drawn as a temporary path on top; the other lines fade to 20% (the store never sees it).
    const scene = drawing ? { ...document, paths: [draftPath(drawing), ...document.paths] } : document
    paintPreview(ctx, {
      scene,
      focusPathId: drawing ? DRAFT_ID : undefined,
      t: timeRef.current,
      hiddenPathIds,
      selectedPause: pause,
      scale: v.scale,
      origin: { x: v.x, y: v.y },
      viewport: { width: canvas.width, height: canvas.height },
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
  }, [draw, size.width, size.height, view.scale, view.x, view.y, scene, hidden, imageVersion, libraryVersion, fontVersion, draft, selectedPause])

  // Pressing Play on a finished scene starts it again.
  useEffect(() => {
    if (playing) timeRef.current = timeOnPlay(storeApi.getState().document, timeRef.current)
  }, [playing, storeApi])

  // The frame loop. Time lives in a ref, not in the store: it changes every frame.
  useEffect(() => {
    if (!playing) return
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      timeRef.current = advanceTime(timeRef.current, now - last, true)
      last = now
      draw()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, draw])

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
    <div className={className} ref={workspaceRef} onMouseDown={onMouseDown}>
      {/* Where "fit" puts the scene: the free area between the bars. It has no size of its own on screen. */}
      <div className="dm-fit-region" ref={regionRef} aria-hidden="true" />
      <canvas ref={canvasRef} className="dm-workspace__canvas" style={{ width: size.width, height: size.height }} aria-label="Your scene" role="img" />
      <div className="dm-stage__label" style={unscaled(view.x, view.y - LABEL_SPACE * UI_SCALE)}>
        <img src={figma.sceneFilm} alt="" width={14} height={14} />
        {sceneName}
      </div>
      <DrawLayer view={view} spaceDown={spaceDown} getTime={getTime} />
      <PauseMarkers scene={scene} hiddenPathIds={hidden} view={view} width={size.width} height={size.height} selected={selectedPause} onActivate={onActivate} onRemove={onRemove} />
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
