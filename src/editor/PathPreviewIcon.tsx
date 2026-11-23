import type { Point } from '../engine'

export const ICON_WIDTH = 100
export const ICON_HEIGHT = 28
const PADDING = 2
const MAX_POINTS = 48

/**
 * The little drawing of a path for a Motion Stack row, as an SVG path string. The path is shrunk to fit the box,
 * keeps its proportions and sits in the middle. Every coordinate stays inside the box.
 */
export function previewPath(points: readonly Point[], width = ICON_WIDTH, height = ICON_HEIGHT): string {
  if (points.length < 2) return ''
  const step = Math.max(1, Math.ceil(points.length / MAX_POINTS))
  const picked = points.filter((_, k) => k % step === 0 || k === points.length - 1)
  const xs = picked.map((p) => p.x)
  const ys = picked.map((p) => p.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const spanX = Math.max(...xs) - minX
  const spanY = Math.max(...ys) - minY
  const room = { w: width - PADDING * 2, h: height - PADDING * 2 }
  const scale = Math.min(spanX > 0 ? room.w / spanX : Infinity, spanY > 0 ? room.h / spanY : Infinity)
  const k = Number.isFinite(scale) ? scale : 0
  const offsetX = (width - spanX * k) / 2
  const offsetY = (height - spanY * k) / 2
  const round = (n: number) => Math.round(n * 100) / 100
  return picked.map((p, i) => `${i === 0 ? 'M' : 'L'}${round(offsetX + (p.x - minX) * k)} ${round(offsetY + (p.y - minY) * k)}`).join(' ')
}

/** A path's small drawing. `faded` is the Hidden look: the line at 15% opacity. */
export function PathPreviewIcon({ points, faded }: { points: readonly Point[]; faded: boolean }) {
  return (
    <svg
      className={faded ? 'dm-path-icon dm-path-icon--faded' : 'dm-path-icon'}
      viewBox={`0 0 ${ICON_WIDTH} ${ICON_HEIGHT}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <path d={previewPath(points)} fill="none" stroke="#1C1917" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
