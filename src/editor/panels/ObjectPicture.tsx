import { SAMPLE_IMAGE_URL } from '../../app/dev/devScene'
import { useImageLibrary, useLibraryVersion } from '../imageLibrary'
import type { MotionObject, ShapeKind } from '../../render/scene'

/**
 * True when a colour would vanish on the white tile (white, cream): its picture then gets a thin #A8A29E outline, so a new
 * white text is still seen. Plain #rgb or #rrggbb; anything else counts as dark.
 */
export function isLight(fill: string): boolean {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(fill.trim())
  if (!m) return false
  const hex = (m[1] as string).length === 3 ? [...(m[1] as string)].map((c) => c + c).join('') : (m[1] as string)
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.85
}

const OUTLINE = '#A8A29E'

function ShapeDrawing({ shape, fill, size }: { shape: ShapeKind; fill: string; size: number }) {
  const edge = isLight(fill) ? { stroke: OUTLINE, strokeWidth: 1 } : {}
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {shape === 'circle' ? <circle cx="12" cy="12" r="9.5" fill={fill} {...edge} /> : null}
      {shape === 'square' ? <rect x="3" y="3" width="18" height="18" rx="2" fill={fill} {...edge} /> : null}
      {shape === 'star' ? <path d="m12 2 3 6.3 6.9.9-5 4.8 1.3 6.8L12 17.4l-6.2 3.4L7.1 14l-5-4.8 6.9-.9Z" fill={fill} {...edge} /> : null}
      {shape === 'triangle' ? <path d="M12 3 21.5 20h-19Z" fill={fill} {...edge} /> : null}
    </svg>
  )
}

/** A small picture of a motion object: its photo, its shape in its colour, or its words. */
export function ObjectPicture({ object, size = 34 }: { object: MotionObject; size?: number }) {
  if (object.kind === 'image') return <ObjectPhoto imageId={object.imageId} size={size} />
  if (object.kind === 'shape') return <ShapeDrawing shape={object.shape} fill={object.fill} size={size} />
  return (
    <span className="dm-tile__text" style={{
        color: object.fill,
        fontSize: Math.max(7, Math.round(size / 3)),
        ...(isLight(object.fill) ? { WebkitTextStroke: `0.6px ${OUTLINE}` } : {}),
      }} aria-hidden="true">
      {object.text}
    </span>
  )
}

/** The photo of an image object: the picture the user chose, or the built-in sample. */
function ObjectPhoto({ imageId, size }: { imageId: string; size: number }) {
  const library = useImageLibrary()
  useLibraryVersion(library)
  const src = library.urlFor(imageId) ?? SAMPLE_IMAGE_URL
  return <img className="dm-tile__picture" src={src} alt="" width={size} height={size} style={{ width: size, height: size }} />
}
