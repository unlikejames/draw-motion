import { useMemo, useState } from 'react'
import { prefersReducedMotion } from '../../editor/ScenePreview'
import { TemplateTile } from '../../editor/TemplateTile'
import type { ImageStore } from '../../render/imageStore'
import { FORMAT_SIZES } from '../../render/scene'
import type { FormatId } from '../../render/scene'
import { buildTemplate } from '../../templates/templates'
import type { TemplateInfo } from '../../templates/templates'

export { prefersReducedMotion, restTime } from '../../editor/ScenePreview'

/**
 * A template card (Figma "Apple look" 400:12544): the square tile with the template on a flat screen at the picked size,
 * then its name (no length line since 28 Nov). Hover or focus plays the motion and shows the purple edge and the pill
 * "Use template". A click anywhere on the card opens it.
 */
export function TemplateCard({ info, size, images, imageVersion, onOpen }: { info: TemplateInfo; size: FormatId | { width: number; height: number }; images: ImageStore; imageVersion: number; onOpen: () => void }) {
  const [active, setActive] = useState(false)
  const blank = info.id === 'blank'
  const playing = active && !blank && !prefersReducedMotion()
  const scene = useMemo(() => buildTemplate(info.id, size), [info.id, size])
  const px = typeof size === 'string' ? FORMAT_SIZES[size] : size
  return (
    <li className="dm-tcard">
      <button
        type="button"
        className="dm-tcard__button"
        aria-label={info.name}
        onClick={onOpen}
        onPointerEnter={() => setActive(true)}
        onPointerLeave={() => setActive(false)}
        onFocus={() => setActive(true)}
        onBlur={() => setActive(false)}
      >
        <TemplateTile
          size={px}
          scene={blank ? null : scene}
          images={images}
          version={imageVersion}
          playing={playing}
          state={active ? 'hover' : 'idle'}
          overlay={
            active ? (
              <span data-testid="template-hover">
                <span className="dm-tcard__dim" />
                <span className="dm-tcard__use">Use template</span>
              </span>
            ) : null
          }
        />
        <span className="dm-tcard__text">
          <span className="dm-tcard__name">{info.name}</span>
        </span>
      </button>
    </li>
  )
}
