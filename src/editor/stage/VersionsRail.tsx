import { useEffect, useRef } from 'react'
import { DiamondLoader } from '../../ui/DiamondLoader'
import type { ImageStore } from '../../render/imageStore'
import { renderScene } from '../../render/renderScene'
import type { Scene } from '../../render/scene'
import type { Stage } from '../../ai/versions'
import { sceneLapMs } from '../../export/plan'

/** A thumbnail's width on the rail (Figma 06: 52; a Reel is 52 x 89). */
export const THUMB_W = 52

/** The height of a thumbnail for a scene's shape: 89 for a Reel, in proportion for the others. */
export function thumbHeight(scene: { width: number; height: number }): number {
  const ratio = scene.height / scene.width
  // a Reel (9:16) is Figma's 52 x 89
  if (ratio > 1.7 && ratio < 1.8) return 89
  return Math.max(24, Math.min(110, Math.round(THUMB_W * ratio)))
}

/** One version drawn small, at about the middle of its run so there is something to see. */
function Thumb({ scene, images, height }: { scene: Scene; images: ImageStore; height: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const ratio = (typeof window !== 'undefined' && window.devicePixelRatio) || 1
    el.width = Math.round((THUMB_W - 4) * ratio)
    el.height = Math.round((height - 4) * ratio)
    const k = Math.min(el.width / scene.width, el.height / scene.height)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, el.width, el.height)
    renderScene(ctx, scene, sceneLapMs(scene) * 0.55, { scale: k, showPaths: false, images })
  }, [scene, images, height])
  return <canvas ref={canvas} className="dm-rail__canvas" style={{ width: THUMB_W - 4, height: height - 4 }} aria-hidden="true" />
}

/**
 * The versions rail (Figma 06 / 07 "Versions rail" 400:15808): small pictures of every version, version 1 at the top, 10
 * apart. The one that shows has a 2 px #6B3FD8 ring; the one being made is an empty tile with the diamond loader in it.
 * Clicking a version shows it (not while one is being made).
 */
export function VersionsRail({ stage, images, onShow }: { stage: Stage; images: ImageStore; onShow: (n: number) => void }) {
  const first = stage.versions[0]
  const height = first ? thumbHeight(first.scene) : 89
  return (
    <ul className="dm-rail" aria-label="Versions">
      {stage.versions.map((v) => (
        <li key={v.n}>
          <button
            type="button"
            // Figma 07: while a version is made, the ring is on its loading tile only (version 1 has its 1 px white 15% edge)
            className={v.n === stage.shown && !stage.making ? 'dm-rail__item dm-rail__item--on' : 'dm-rail__item'}
            style={{ width: THUMB_W, height }}
            aria-label={`Version ${v.n}`}
            aria-current={v.n === stage.shown ? 'true' : undefined}
            disabled={stage.making !== null}
            onClick={() => onShow(v.n)}
          >
            <Thumb scene={v.scene} images={images} height={height} />
          </button>
        </li>
      ))}
      {stage.making ? (
        <li>
          <span className="dm-rail__item dm-rail__item--making" style={{ width: THUMB_W, height }} role="img" aria-label={`Version ${stage.making.n}, being made`}>
            <DiamondLoader size={30} />
          </span>
        </li>
      ) : null}
    </ul>
  )
}
