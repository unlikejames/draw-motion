import { useEffect, useRef, useState } from 'react'
import type { PlanPhoto } from '../../ai/buildFromPlan'
import { SizeMenu } from '../../app/start/SizeMenu'
import chevronIcon from '../../app/start/assets/describe/chevron-light.svg'
import removeIcon from '../../app/start/assets/describe/remove-light.svg'
import sizeIcon from '../../app/start/assets/describe/size-light.svg'
import type { ImageStore } from '../../render/imageStore'
import type { FormatId } from '../../render/scene'

/** The photo drawn small and round for its chip (Figma 400:15829: 20 x 20, cut to fill). */
function PhotoThumb({ photo, images }: { photo: PlanPhoto; images: ImageStore }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    const entry = images.get(photo.imageId)
    if (!el || !ctx || !entry) return
    const ratio = (typeof window !== 'undefined' && window.devicePixelRatio) || 1
    el.width = el.height = Math.round(20 * ratio)
    const k = Math.max(el.width / entry.width, el.height / entry.height)
    const w = entry.width * k
    const h = entry.height * k
    ctx.clearRect(0, 0, el.width, el.height)
    ctx.drawImage(entry.source, (el.width - w) / 2, (el.height - h) / 2, w, h)
  }, [photo.imageId, images])
  return <canvas ref={canvas} className="dm-pill__icon dm-describe__thumb" width={20} height={20} aria-hidden="true" />
}

export interface StageChipsProps {
  /** The seller's photo, while the next versions still use it. */
  photo: PlanPhoto | undefined
  images: ImageStore
  onRemovePhoto: () => void
  /** The size words of the next version ("Reel 9:16"), and which format that is. */
  sizeLabel: string
  format: FormatId | undefined
  onPickSize: (id: FormatId) => void
}

/**
 * The prompt bar's chips on the stage (Figma 06 / 07 "Options" 400:15827): the photo (its picture, the name and an x that
 * makes the next versions without it) and the size with its chevron, which opens the start screen's size menu for the
 * next version. The same chips as the start screen's box.
 */
export function StageChips({ photo, images, onRemovePhoto, sizeLabel, format, onPickSize }: StageChipsProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const sizeButton = useRef<HTMLButtonElement>(null)
  return (
    <div className="dm-describe__options">
      {photo ? (
        <span className="dm-pill dm-describe__chip dm-describe__chip--photo">
          <PhotoThumb photo={photo} images={images} />
          <span className="dm-describe__filename">{photo.fileName}</span>
          <button type="button" className="dm-pill__icon dm-describe__remove" aria-label={`Remove ${photo.fileName}`} onClick={onRemovePhoto}>
            <img src={removeIcon} alt="" width={12} height={12} />
          </button>
        </span>
      ) : null}
      <button
        ref={sizeButton}
        type="button"
        className="dm-pill dm-describe__chip dm-describe__chip--size"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label={`Size: ${sizeLabel}`}
        onClick={() => setMenuOpen((o) => !o)}
      >
        <img className="dm-pill__icon" src={sizeIcon} alt="" width={16} height={16} />
        <span>{sizeLabel}</span>
        <img className="dm-pill__icon dm-pill__icon--small" src={chevronIcon} alt="" width={12} height={12} />
      </button>
      {menuOpen ? (
        <SizeMenu
          anchor={sizeButton}
          current={format ?? 'custom'}
          onPick={(id) => {
            onPickSize(id)
            setMenuOpen(false)
          }}
          onClose={() => setMenuOpen(false)}
        />
      ) : null}
    </div>
  )
}
