import type { Point } from '../engine'

/** The thumbnail of a Paths row (Figma 271:2642): a 44 x 32 rounded box. */
export const ICON_WIDTH = 44
export const ICON_HEIGHT = 32
/** The drawing sits about 3 px inside the box (Figma: a 37.7 px wide drawing at x 3.1). */
const PADDING = 3
const MAX_POINTS = 48
/** The line colours (Figma 271:2643, 271:2656): dark, purple on the selected row. */
export const PREVIEW_STROKE = { normal: '#17121F', selected: '#6B3FD8' }

/**
 * True for a path that reads as a shape, not a line: its ends are close together compared with its size (a closed square,
 * circle or star, a spiral, a loop).
 */
export function looksLikeShape(points: readonly Point[]): boolean {
  if (points.length < 3) return false
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const diagonal = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
  const a = points[0]
  const b = points[points.length - 1]
  return diagonal > 0 && Math.hypot(b.x - a.x, b.y - a.y) / diagonal < 0.6
}

/**
 * The little drawing of a path, as an SVG path string: the path as it is on the scene, scaled down to fit the box and
 * centred (Figma: a wave line becomes a flat 38 x 11 drawing). Every coordinate stays inside the box.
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
  const roomW = width - PADDING * 2
  const roomH = height - PADDING * 2
  const round = (n: number) => Math.round(n * 100) / 100
  const k = Math.min(spanX > 0 ? roomW / spanX : Infinity, spanY > 0 ? roomH / spanY : Infinity)
  const scale = Number.isFinite(k) ? k : 0
  const ox = (width - spanX * scale) / 2
  const oy = (height - spanY * scale) / 2
  return picked.map((p, i) => `${i === 0 ? 'M' : 'L'}${round(ox + (p.x - minX) * scale)} ${round(oy + (p.y - minY) * scale)}`).join(' ')
}

/** A path's thumbnail. `faded` is the hidden look; `selected` draws the line purple on white. */
export function PathPreviewIcon({ points, faded, selected = false }: { points: readonly Point[]; faded: boolean; selected?: boolean }) {
  return (
    <span className={['dm-thumb', selected ? 'dm-thumb--selected' : '', faded ? 'dm-thumb--faded' : ''].filter(Boolean).join(' ')} aria-hidden="true">
      <svg className="dm-path-icon" viewBox={`0 0 ${ICON_WIDTH} ${ICON_HEIGHT}`} width={ICON_WIDTH} height={ICON_HEIGHT} focusable="false">
        <path
          d={previewPath(points)}
          fill="none"
          stroke={selected ? PREVIEW_STROKE.selected : PREVIEW_STROKE.normal}
          strokeOpacity={faded ? 0.15 : 1}
          strokeWidth="1.02"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  )
}
