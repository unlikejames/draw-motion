import { useEffect, useMemo, useRef, useState } from 'react'
import { sceneLapMs } from '../../export/plan'
import { PoseCache } from '../../engine'
import type { ImageStore } from '../../render/imageStore'
import { renderScene } from '../../render/renderScene'
import type { Scene } from '../../render/scene'
import { clock } from '../export/doneInfo'
import playIcon from '../assets/figma/done-play.svg'
import pauseIcon from '../assets/figma/stage-pause.svg'

/** The box a scene gets on the stage: as big as fits in `maxWidth` x `maxHeight`, in the scene's own shape (Figma 06: 394 x 700 for a Reel). */
export function stageBox(scene: { width: number; height: number }, maxWidth = 760, maxHeight = 700): { width: number; height: number } {
  const k = Math.min(maxWidth / scene.width, maxHeight / scene.height)
  return { width: Math.round(scene.width * k), height: Math.round(scene.height * k) }
}

/**
 * The result, playing big on a loop (Figma 06 "Result (plays on loop)" 400:15782): the scene drawn with the editor's own
 * render function, a soft dark scrim at the bottom with a round pause / play button, a thin progress bar and "0:01 / 0:03".
 * It plays even with reduced motion: it is the seller's own preview, not decoration.
 */
export function StagePlayer({ scene, images, width, height }: { scene: Scene; images: ImageStore; width: number; height: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const progress = useRef<HTMLSpanElement>(null)
  const [playing, setPlaying] = useState(true)
  const [second, setSecond] = useState(0)
  const lap = useMemo(() => sceneLapMs(scene), [scene])
  const now = useRef(0)

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const ratio = (typeof window !== 'undefined' && window.devicePixelRatio) || 1
    el.width = Math.round(width * ratio)
    el.height = Math.round(height * ratio)
    const k = Math.min(width / scene.width, height / scene.height) * ratio
    const cache = new PoseCache()
    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, el.width, el.height)
      renderScene(ctx, scene, now.current, { scale: k, showPaths: false, images, cache })
      if (progress.current) progress.current.style.width = `${lap > 0 ? Math.min(100, (now.current / lap) * 100) : 0}%`
      const s = Math.floor(now.current / 1000)
      setSecond((prev) => (prev === s ? prev : s))
    }
    draw()
    if (!playing) return
    let frame = 0
    let last = performance.now()
    const tick = (at: number) => {
      now.current = (now.current + Math.min(250, at - last)) % Math.max(1, lap)
      last = at
      draw()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [scene, lap, images, playing, width, height])

  return (
    <div className="dm-stageplayer" style={{ width, height }}>
      <canvas ref={canvas} className="dm-stageplayer__canvas" style={{ width, height }} role="img" aria-label="Your post, playing" />
      <div className="dm-stageplayer__controls">
        <button type="button" className="dm-stageplayer__toggle" aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying((p) => !p)}>
          <img src={playing ? pauseIcon : playIcon} alt="" width={44} height={44} />
        </button>
        <span className="dm-stageplayer__track" aria-hidden="true">
          <span ref={progress} className="dm-stageplayer__progress" />
        </span>
        <span className="dm-stageplayer__time" role="timer" aria-label={`${clock(second)} of ${clock(lap / 1000)}`}>
          {clock(second)} / {clock(lap / 1000)}
        </span>
      </div>
    </div>
  )
}
