import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { PoseCache } from '../../engine'
import { planExport } from '../../export/plan'
import { detectExport } from '../../export/support'
import type { ExportSupport } from '../../export/support'
import { ImageStore } from '../../render/imageStore'
import { renderScene } from '../../render/renderScene'
import { ControlPanel, Transport } from './DevControls'
import { SAMPLE_IMAGE_ID, loadSampleImage, makeDevScene } from './devScene'
import { pickSettings, useDevStore } from './devStore'
import { ExportPanel } from './ExportPanel'
import { IDLE, exportReducer, runExport } from './exportController'
import type { ExportKind } from './exportController'
import { advanceTime, formatSeconds, timeOnPlay } from './playback'

// TEMPORARY test page. It proves the motion engine and the export work end to end.
// Delete src/app/dev (and its line in main.tsx) when the real editor lands.

/** The canvas is drawn at half the real size (540 x 960) and shown smaller on screen. */
export const PREVIEW_WIDTH = 540
export const PREVIEW_HEIGHT = 960

export function DevPage() {
  const s = useDevStore()
  const scene = useMemo(
    () => makeDevScene(pickSettings(s)),
    // Rebuilt only when a control changes.
    [s.feel, s.speed, s.spacing, s.loop, s.reverse, s.faceDirection, s.smoothness, s.starStops],
  )
  const images = useMemo(() => new ImageStore(), [])
  const cache = useMemo(() => new PoseCache(), [scene])
  const [imageReady, setImageReady] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const clockRef = useRef<HTMLOutputElement>(null)
  const timeRef = useRef(0)
  const [exportState, dispatchExport] = useReducer(exportReducer, IDLE)
  const [support, setSupport] = useState<ExportSupport | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    let cancelled = false
    loadSampleImage()
      .then((entry) => {
        if (cancelled) return
        images.set(SAMPLE_IMAGE_ID, entry)
        setImageReady(true)
      })
      .catch(() => undefined) // the placeholder box is drawn instead
    return () => {
      cancelled = true
    }
  }, [images])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const draw = () => {
      renderScene(ctx, scene, timeRef.current, { scale: canvas.width / scene.width, showPaths: true, images, cache })
      if (clockRef.current) clockRef.current.textContent = formatSeconds(timeRef.current)
    }
    if (!s.playing) {
      draw()
      return
    }
    let raf = 0
    let last: number | null = null
    const frame = (now: number) => {
      timeRef.current = advanceTime(timeRef.current, last === null ? 0 : now - last, true)
      last = now
      draw()
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [scene, s.playing, images, cache, imageReady])

  // Ask the browser what it can export, once per frame rate.
  const { width: videoWidth, height: videoHeight } = planExport(scene, { fps: s.fps, loops: 1 })
  useEffect(() => {
    let stale = false
    void detectExport(videoWidth, videoHeight, s.fps).then((result) => {
      if (!stale) setSupport(result)
    })
    return () => {
      stale = true
    }
  }, [videoWidth, videoHeight, s.fps])

  useEffect(() => () => abortRef.current?.abort(), [])

  const startExport = (kind: ExportKind) => {
    const controller = new AbortController()
    abortRef.current = controller
    const wasPlaying = s.playing
    s.setPlaying(false) // the preview rests while the video is made
    void runExport(kind, scene, { fps: s.fps, loops: s.loops }, images, controller.signal, dispatchExport).finally(() => {
      abortRef.current = null
      if (wasPlaying) useDevStore.getState().setPlaying(true)
    })
  }

  const play = () => {
    timeRef.current = timeOnPlay(scene, timeRef.current)
    s.setPlaying(true)
  }
  const restart = () => {
    timeRef.current = 0
    s.setPlaying(true)
  }

  return (
    <main className="dev-page">
      <p className="dev-banner" role="note">
        Temporary test page. It checks the motion and the video export, and will be removed.
      </p>
      <div className="dev-layout">
        <section className="dev-stage" aria-label="Preview">
          <canvas ref={canvasRef} className="dev-canvas" width={PREVIEW_WIDTH} height={PREVIEW_HEIGHT} />
          <Transport playing={s.playing} onPlay={play} onPause={() => s.setPlaying(false)} onRestart={restart} clockRef={clockRef} />
        </section>
        <aside className="dev-panel" aria-label="Controls">
          <h1>Draw Motion</h1>
          <p className="dev-muted">One path, three things on it, one stop in the middle.</p>
          <ControlPanel state={s} actions={s} />
          <ExportPanel
            support={support}
            state={exportState}
            fps={s.fps}
            loops={s.loops}
            onFps={s.setFps}
            onLoops={s.setLoops}
            onExport={startExport}
            onCancel={() => abortRef.current?.abort()}
          />
        </aside>
      </div>
    </main>
  )
}
