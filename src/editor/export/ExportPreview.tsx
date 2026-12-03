import { useEffect, useMemo, useRef, useState } from 'react'
import pauseIcon from '../assets/figma/done-pause.svg'
import playIcon from '../assets/figma/done-play.svg'
import { sceneLapMs } from '../../export/plan'
import type { ImageStore } from '../../render/imageStore'
import { renderScene } from '../../render/renderScene'
import type { Scene } from '../../render/scene'
import { prefersReducedMotion, restTime } from '../ScenePreview'
import { clock, previewSize } from './doneInfo'

/**
 * The scene playing in the Export window before it is made (James's "Export — settings (proposed)", Figma 602:5624): at its
 * real shape, on a loop, with pause and play, a thin progress bar and "0:01 / 0:03" on the same soft gradient as the done
 * window, so what you are about to export is what you see. With Reduce Motion it starts paused, where everything rests.
 * `version` draws it again when pictures or fonts arrive.
 */
export function ExportPreview({ scene, images, version = 0 }: { scene: Scene; images: ImageStore; version?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const lap = useMemo(() => sceneLapMs(scene), [scene])
  const box = previewSize(scene.width, scene.height)
  const [playing, setPlaying] = useState(() => !prefersReducedMotion())
  // where the preview is, in ms from the start of the scene; kept across pause and play
  const at = useRef(playing ? 0 : restTime(lap))
  const [shown, setShown] = useState(at.current)

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const ratio = (typeof window !== 'undefined' && window.devicePixelRatio) || 1
    el.width = Math.round(box.width * ratio)
    el.height = Math.round(box.height * ratio)
    const k = Math.max(box.width / scene.width, box.height / scene.height) * ratio
    const origin = { x: (el.width - scene.width * k) / 2, y: (el.height - scene.height * k) / 2 }
    const draw = (t: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, el.width, el.height)
      renderScene(ctx, scene, t, { scale: k, showPaths: false, images, origin })
    }
    draw(Math.min(lap, at.current))
    if (!playing) return
    // a one-off motion rests 0.6 s at its end before it starts again, like every other preview
    const cycle = Math.max(1, lap + 600)
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      at.current = (at.current + now - last) % cycle
      last = now
      const t = Math.min(lap, at.current)
      draw(t)
      setShown(t)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [scene, lap, images, version, playing, box.width, box.height])

  const played = lap > 0 ? Math.min(1, shown / lap) : 0
  return (
    <div className="dm-done__video" style={{ width: box.width, height: box.height }}>
      <canvas ref={canvas} className="dm-done__media" style={{ width: box.width, height: box.height }} aria-label="Preview of your video" role="img" />
      <div className="dm-done__controls">
        <button type="button" className="dm-done__play" aria-label={playing ? 'Pause the preview' : 'Play the preview'} onClick={() => setPlaying((p) => !p)}>
          <img src={playing ? pauseIcon : playIcon} alt="" width={28} height={28} />
        </button>
        <span className="dm-done__track" aria-hidden="true">
          <span className="dm-done__progress" style={{ width: `${played * 100}%` }} />
        </span>
        <span className="dm-done__time">
          {clock(shown / 1000)} / {clock(lap / 1000)}
        </span>
      </div>
    </div>
  )
}
