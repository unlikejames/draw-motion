import { useId } from 'react'
import { SAMPLE_IMAGE_URL } from '../../app/dev/devScene'
import { useImageLibrary, useLibraryVersion } from '../imageLibrary'
import type { MotionObject, ShapeKind } from '../../render/scene'
import { OUTLINES, isOutline, outlineTransform } from '../../render/shapes'
import type { Fill } from '../../render/fill'
import { fillCss } from '../../render/fill'

function ShapeDrawing({ shape, fill: paint, size }: { shape: ShapeKind; fill: Fill; size: number }) {
  const id = useId()
  const g = typeof paint === 'string' ? null : paint
  const fill = g ? `url(#${id.replace(/:/g, '')})` : (paint as string)
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {g ? (
        <defs>
          <linearGradient id={id.replace(/:/g, '')} gradientTransform={`rotate(${g.angle - 90} 0.5 0.5)`}>
            <stop offset="0" stopColor={g.from} />
            <stop offset="1" stopColor={g.to} />
          </linearGradient>
        </defs>
      ) : null}
      {shape === 'circle' ? <circle cx="12" cy="12" r="9.5" fill={fill} /> : null}
      {shape === 'square' ? <rect x="3" y="3" width="18" height="18" rx="2" fill={fill} /> : null}
      {shape === 'star' ? <path d="m12 2 3 6.3 6.9.9-5 4.8 1.3 6.8L12 17.4l-6.2 3.4L7.1 14l-5-4.8 6.9-.9Z" fill={fill} /> : null}
      {shape === 'triangle' ? <path d="M12 3 21.5 20h-19Z" fill={fill} /> : null}
      {isOutline(shape) ? (
        <g transform="translate(2 2) scale(0.2)">
          <path transform={outlineTransform(shape)} d={OUTLINES[shape].d} fill={fill} />
        </g>
      ) : null}
    </svg>
  )
}

/** A small picture of a motion object: its photo, its shape in its colour, or its words. */
export function ObjectPicture({ object, size = 34 }: { object: MotionObject; size?: number }) {
  if (object.kind === 'image') return <ObjectPhoto imageId={object.imageId} size={size} />
  if (object.kind === 'shape') return <ShapeDrawing shape={object.shape} fill={object.fill} size={size} />
  if (object.kind === 'group') {
    // a group shows its first child
    const first = object.children[0]
    return first ? <ObjectPicture object={first} size={size} /> : null
  }
  return (
    <span
      className="dm-tile__text"
      style={{
        ...(typeof object.fill === 'string' ? { color: object.fill } : { backgroundImage: fillCss(object.fill), WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }),
        fontSize: Math.max(7, Math.round(size / 3)),
      }}
      aria-hidden="true"
    >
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
