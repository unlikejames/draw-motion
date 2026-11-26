import { useMemo, useState } from 'react'
import { ScenePreview, prefersReducedMotion } from '../../editor/ScenePreview'
import type { ImageStore } from '../../render/imageStore'
import type { FormatId } from '../../render/scene'
import { buildTemplate } from '../../templates/templates'
import type { TemplateInfo } from '../../templates/templates'
import plusIcon from './assets/blank-plus.svg'
import playIcon from './assets/playing-preview.svg'

export { prefersReducedMotion, restTime } from '../../editor/ScenePreview'

/** The card's picture box (Figma 78:638 and the others): 188 x 334. */
export const CARD = { width: 188, height: 334 }

/**
 * A template card (Figma 78:649): the preview, then the name and its length line. Hovering or focusing it plays the motion and
 * shows the play mark and "Use template" (78:658). A click anywhere on the card opens it.
 */
export function TemplateCard({ info, size, images, imageVersion, onOpen }: { info: TemplateInfo; size: FormatId | { width: number; height: number }; images: ImageStore; imageVersion: number; onOpen: () => void }) {
  const [active, setActive] = useState(false)
  const blank = info.id === 'blank'
  const playing = active && !blank && !prefersReducedMotion()
  const scene = useMemo(() => buildTemplate(info.id, size), [info.id, size])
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
            <ScenePreview scene={scene} width={CARD.width} height={CARD.height} images={images} version={imageVersion} playing={playing} className="dm-tcard__canvas" />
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
