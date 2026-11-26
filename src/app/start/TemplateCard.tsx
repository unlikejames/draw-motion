import { useEffect, useMemo, useRef, useState } from 'react'
import { sceneLapMs } from '../../export/plan'
import type { ImageStore } from '../../render/imageStore'
import { renderScene } from '../../render/renderScene'
import type { FormatId } from '../../render/scene'
import { buildTemplate } from '../../templates/templates'
import type { TemplateInfo } from '../../templates/templates'
import plusIcon from './assets/blank-plus.svg'
import playIcon from './assets/playing-preview.svg'

/** The card's picture box (Figma 78:638 and the others): 188 x 334. */
export const CARD = { width: 188, height: 334 }

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** The moment shown while the card is still: where everything comes to rest (just before a loop starts again). */
export function restTime(lapMs: number): number {
  return Math.max(0, lapMs - 1)
}

/** The template's scene drawn on a small canvas, fitted in the card. Hover plays its motion; reduced motion keeps the still picture. */
function Preview({ info, size, images, imageVersion, playing }: { info: TemplateInfo; size: FormatId | { width: number; height: number }; images: ImageStore; imageVersion: number; playing: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useMemo(() => buildTemplate(info.id, size), [info.id, size])
  const lap = useMemo(() => sceneLapMs(scene), [scene])

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const ratio = window.devicePixelRatio || 1
    el.width = Math.round(CARD.width * ratio)
    el.height = Math.round(CARD.height * ratio)
    const k = Math.min(CARD.width / scene.width, CARD.height / scene.height) * ratio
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
    // plays from the start; a one-off motion starts again after a short rest, so the card keeps moving while hovered
    let frame = 0
    const start = performance.now()
    const cycle = lap + 600
    const tick = (now: number) => {
      draw(Math.min(lap, (now - start) % cycle))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [scene, lap, images, imageVersion, playing])

  return <canvas ref={canvas} className="dm-tcard__canvas" style={{ width: CARD.width, height: CARD.height }} aria-hidden="true" />
}

/**
 * A template card (Figma 78:649): the preview, then the name and its length line. Hovering or focusing it plays the motion and
 * shows the play mark and "Use template" (78:658). A click anywhere on the card opens it.
 */
export function TemplateCard({ info, size, images, imageVersion, onOpen }: { info: TemplateInfo; size: FormatId | { width: number; height: number }; images: ImageStore; imageVersion: number; onOpen: () => void }) {
  const [active, setActive] = useState(false)
  const blank = info.id === 'blank'
  const playing = active && !blank && !prefersReducedMotion()
  return (
    <li className="dm-tcard">
      <button
        type="button"
        className="dm-tcard__button"
        aria-label={`${info.name}, ${info.line}`}
        onClick={onOpen}
        onPointerEnter={() => setActive(true)}
        onPointerLeave={() => setActive(false)}
        onFocus={() => setActive(true)}
        onBlur={() => setActive(false)}
      >
        <span className="dm-tcard__preview" style={{ background: info.card }}>
          {blank ? (
            <span className="dm-tcard__blank">
              <img src={plusIcon} alt="" width={40} height={40} />
              Start from scratch
            </span>
          ) : (
            <Preview info={info} size={size} images={images} imageVersion={imageVersion} playing={playing} />
          )}
          {active && !blank ? (
            <span className="dm-tcard__hover" data-testid="template-hover">
              <img className="dm-tcard__play" src={playIcon} alt="" width={44} height={44} />
              <span className="dm-tcard__use">Use template</span>
            </span>
          ) : null}
        </span>
        <span className="dm-tcard__text">
          <span className="dm-tcard__name">{info.name}</span>
          <span className="dm-tcard__line">{info.line}</span>
        </span>
      </button>
    </li>
  )
}
