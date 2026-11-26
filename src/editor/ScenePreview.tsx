import { useEffect, useMemo, useRef } from 'react'
import { sceneLapMs } from '../export/plan'
import type { ImageStore } from '../render/imageStore'
import { renderScene } from '../render/renderScene'
import type { Scene } from '../render/scene'

/** The moment shown while a preview is still: where everything comes to rest (just before a loop starts again). */
export function restTime(lapMs: number): number {
  return Math.max(0, lapMs - 1)
}

/** True when the user asked for less motion: previews then stay still. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * A scene drawn small with the same render code as the editor and the export, fitted in `width` x `height` (no path lines;
 * `fit="cover"` fills the box and cuts what spills over).
 * Still: where everything comes to rest. Playing: from the start, again and again (a one-off motion rests 0.6 s first).
 * `version` draws it again when pictures arrive.
 */
export function ScenePreview({ scene, width, height, images, version = 0, playing, className, fit = 'contain' }: { scene: Scene; width: number; height: number; images: ImageStore; version?: number; playing: boolean; className?: string; fit?: 'contain' | 'cover' }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const lap = useMemo(() => sceneLapMs(scene), [scene])

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const ratio = (typeof window !== 'undefined' && window.devicePixelRatio) || 1
    el.width = Math.round(width * ratio)
    el.height = Math.round(height * ratio)
    // contain: the whole scene fits; cover: it fills the box and the overflow is cut (the tiles' little screens)
    const k = (fit === 'cover' ? Math.max : Math.min)(width / scene.width, height / scene.height) * ratio
    const origin = { x: (el.width - scene.width * k) / 2, y: (el.height - scene.height * k) / 2 }
    const draw = (t: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, el.width, el.height)
      renderScene(ctx, scene, t, { scale: k, showPaths: false, images, origin })
    }
    if (!playing) {
      draw(restTime(lap))
      return
    }
    let frame = 0
    const start = performance.now()
    const cycle = lap + 600
    const tick = (now: number) => {
      draw(Math.min(lap, (now - start) % cycle))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [scene, lap, images, version, playing, width, height, fit])

  return <canvas ref={canvas} className={className} style={{ width, height, display: 'block' }} aria-hidden="true" />
}
