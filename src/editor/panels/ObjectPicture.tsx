import { SAMPLE_IMAGE_URL } from '../../app/dev/devScene'
import type { MotionObject } from '../../render/scene'

function ShapeDrawing({ shape, fill, size }: { shape: 'circle' | 'square' | 'star'; fill: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {shape === 'circle' ? <circle cx="12" cy="12" r="9.5" fill={fill} /> : null}
      {shape === 'square' ? <rect x="3" y="3" width="18" height="18" rx="2" fill={fill} /> : null}
      {shape === 'star' ? <path d="m12 2 3 6.3 6.9.9-5 4.8 1.3 6.8L12 17.4l-6.2 3.4L7.1 14l-5-4.8 6.9-.9Z" fill={fill} /> : null}
    </svg>
  )
}

/** A small picture of a motion object: its photo, its shape in its colour, or its words. */
export function ObjectPicture({ object, size = 34 }: { object: MotionObject; size?: number }) {
  if (object.kind === 'image') return <img className="dm-tile__picture" src={SAMPLE_IMAGE_URL} alt="" width={size} height={size} style={{ width: size, height: size }} />
  if (object.kind === 'shape') return <ShapeDrawing shape={object.shape} fill={object.fill} size={size} />
  return (
    <span className="dm-tile__text" style={{ color: object.fill, fontSize: Math.max(7, Math.round(size / 3)) }} aria-hidden="true">
      {object.text}
    </span>
  )
}
