import type { Point } from '../engine'

/** The drawing box in a Motion Stack row (Figma 153:5153): 116 wide, 32 high. */
export const ICON_WIDTH = 116
export const ICON_HEIGHT = 32
const PADDING = 2
const MAX_POINTS = 48

/**
 * True for a path that reads as a shape, not a line: its ends are close together compared with its size (a closed square,
 * circle or star, a spiral, a loop). Its drawing keeps its proportions; a line is stretched to the box like the Figma rows.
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
 * The little drawing of a path for a Motion Stack row, as an SVG path string. Like the Figma drawing a line is stretched
 * to fill the box; a shape (see `looksLikeShape`) keeps its proportions, centred. Every coordinate stays inside the box.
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
  if (looksLikeShape(picked) && spanX > 0 && spanY > 0) {
    const k = Math.min(roomW / spanX, roomH / spanY)
    const ox = (width - spanX * k) / 2
    const oy = (height - spanY * k) / 2
    return picked.map((p, i) => `${i === 0 ? 'M' : 'L'}${round(ox + (p.x - minX) * k)} ${round(oy + (p.y - minY) * k)}`).join(' ')
  }
  const toX = (x: number) => (spanX > 0 ? PADDING + ((x - minX) / spanX) * roomW : width / 2)
  const toY = (y: number) => (spanY > 0 ? PADDING + ((y - minY) / spanY) * roomH : height / 2)
  return picked.map((p, i) => `${i === 0 ? 'M' : 'L'}${round(toX(p.x))} ${round(toY(p.y))}`).join(' ')
}

/** A path's small drawing. `faded` is the Hidden look: the line at 15% opacity. */
export function PathPreviewIcon({ points, faded }: { points: readonly Point[]; faded: boolean }) {
  return (
    <svg
      className={faded ? 'dm-path-icon dm-path-icon--faded' : 'dm-path-icon'}
      viewBox={`0 0 ${ICON_WIDTH} ${ICON_HEIGHT}`}
      width={ICON_WIDTH}
      height={ICON_HEIGHT}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <path d={previewPath(points)} fill="none" stroke="#000000" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
