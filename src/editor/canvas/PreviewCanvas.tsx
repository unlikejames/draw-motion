import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { PoseCache } from '../../engine'
import { ImageStore } from '../../render/imageStore'
import { advanceTime, timeOnPlay } from '../../render/playback'
import { SAMPLE_IMAGE_ID, loadSampleImage } from '../../app/dev/devScene'
import { removePause } from '../../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import type { PauseSelection } from '../../store/editorStore'
import { figma } from '../figma'
import { FeelBadge } from './FeelBadge'
import { PauseMarkers } from './PauseMarkers'
import { DEFAULT_BOX, REFERENCE_SCALE, fitScale } from './fitScale'
import type { Size } from './fitScale'
import { paintPreview } from './paintPreview'

/** Puts the sample picture into the store. Swapped out in tests (jsdom cannot decode pictures). */
export type LoadImages = (images: ImageStore) => Promise<void>

export const loadSampleImages: LoadImages = async (images) => {
  images.set(SAMPLE_IMAGE_ID, await loadSampleImage())
}

/** The scene label (15px) and the 8px gap under it. */
export const LABEL_SPACE = 23

/** The space the preview may use. It follows the centre area when the browser can measure it. */
function useBox(): [RefObject<HTMLDivElement>, Size] {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<Size>(DEFAULT_BOX)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect()
      // the label above the scene takes 15px and an 8px gap
      if (width > 0 && height > 0) setBox({ width, height: height - LABEL_SPACE })
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, box]
}

export function PreviewCanvas({ loadImages = loadSampleImages }: { loadImages?: LoadImages }) {
  const storeApi = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const hidden = useEditor((s) => s.hiddenPathIds)
  const playing = useEditor((s) => s.playing)
  const selectedPause = useEditor((s) => s.selectedPause)
  const selectedPathId = useEditor((s) => s.selectedPathId)
  const selectedFeel = useEditor((s) => s.document.paths.find((p) => p.id === s.selectedPathId)?.feel ?? null)

  const [boxRef, box] = useBox()
  const scale = fitScale(scene, box, REFERENCE_SCALE)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const timeRef = useRef(0)
  const images = useMemo(() => new ImageStore(), [])
  const cache = useMemo(() => new PoseCache(), [scene])
  const [imageVersion, setImageVersion] = useState(0)

  useEffect(() => {
    let alive = true
    loadImages(images)
      .then(() => alive && setImageVersion((v) => v + 1))
      .catch(() => undefined) // a missing picture shows the placeholder
    return () => {
      alive = false
    }
  }, [images, loadImages])

  const draw = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const { document, hiddenPathIds } = storeApi.getState()
    paintPreview(ctx, {
      scene: document,
      t: timeRef.current,
      hiddenPathIds,
      scale,
      pixelRatio: window.devicePixelRatio || 1,
      images,
      cache,
    })
  }, [storeApi, scale, images, cache])

  // Size the canvas, then draw again whenever something the picture depends on changes.
  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas) {
      const ratio = window.devicePixelRatio || 1
      canvas.width = Math.round(scene.width * scale * ratio)
      canvas.height = Math.round(scene.height * scale * ratio)
    }
    draw()
  }, [draw, scene.width, scene.height, scale, scene, hidden, imageVersion])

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

  const onActivate = (selection: PauseSelection) => {
    const state = storeApi.getState()
    const isSelected = state.selectedPause?.pathId === selection.pathId && state.selectedPause.index === selection.index
    if (isSelected) {
      state.edit(removePause(selection.pathId, selection.index))
      state.selectPause(null)
    } else {
      state.selectPause(selection)
    }
  }

  return (
    <div className="dm-stage" ref={boxRef}>
      <div className="dm-stage__block">
        <div className="dm-stage__label">
          <img src={figma.sceneFilm} alt="" width={14} height={14} />
          Scene 1
        </div>
        <div
          className="dm-stage__scene"
          style={{ width: scene.width * scale, height: scene.height * scale }}
          onClick={() => storeApi.getState().selectPause(null)}
          data-path={selectedPathId ?? ''}
        >
          <canvas ref={canvasRef} className="dm-stage__canvas" style={{ width: scene.width * scale, height: scene.height * scale }} aria-label="Your scene" role="img" />
          <PauseMarkers scene={scene} hiddenPathIds={hidden} scale={scale} selected={selectedPause} onActivate={onActivate} />
          {selectedFeel ? <FeelBadge feel={selectedFeel} /> : null}
        </div>
      </div>
    </div>
  )
}
