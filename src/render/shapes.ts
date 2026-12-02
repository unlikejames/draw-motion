/**
 * The extra shapes (James, 2 Dec: "16 more"). Each one is an outline in a 100 x 100 box, written with absolute M, L, C and Z
 * only, so the canvas, the menu icons and the layer pictures all draw the same outline. The outline fills its box, and the
 * shape is stretched to the object's width and height (a few start wider than tall: `aspect`).
 */
export interface ShapeOutline {
  name: string
  d: string
  /** Height over width when it is added. Absent: square. */
  aspect?: number
}

const K = 0.5523 // a quarter circle as one cubic curve

function roundedRect(x: number, y: number, w: number, h: number, r: number): string {
  const k = r * K
  return [
    `M${x + r} ${y}`,
    `L${x + w - r} ${y}`,
    `C${x + w - r + k} ${y} ${x + w} ${y + r - k} ${x + w} ${y + r}`,
    `L${x + w} ${y + h - r}`,
    `C${x + w} ${y + h - r + k} ${x + w - r + k} ${y + h} ${x + w - r} ${y + h}`,
    `L${x + r} ${y + h}`,
    `C${x + r - k} ${y + h} ${x} ${y + h - r + k} ${x} ${y + h - r}`,
    `L${x} ${y + r}`,
    `C${x} ${y + r - k} ${x + r - k} ${y} ${x + r} ${y}`,
    'Z',
  ].join(' ')
}

export const OUTLINES = {
  heart: { name: 'Heart', d: 'M50 100 C20 78 0 58 0 32 C0 14 13 0 29 0 C39 0 46 6 50 14 C54 6 61 0 71 0 C87 0 100 14 100 32 C100 58 80 78 50 100 Z' },
  diamond: { name: 'Diamond', d: 'M50 0 L100 50 L50 100 L0 50 Z' },
  pentagon: { name: 'Pentagon', d: 'M50 0 L100 38.2 L80.9 100 L19.1 100 L0 38.2 Z' },
  hexagon: { name: 'Hexagon', d: 'M100 50 L75 100 L25 100 L0 50 L25 0 L75 0 Z', aspect: 0.866 },
  octagon: { name: 'Octagon', d: 'M100 70.7 L70.7 100 L29.3 100 L0 70.7 L0 29.3 L29.3 0 L70.7 0 L100 29.3 Z' },
  rounded: { name: 'Rounded square', d: roundedRect(0, 0, 100, 100, 22) },
  pill: { name: 'Pill', d: 'M25 0 L75 0 C88.8 0 100 22.4 100 50 C100 77.6 88.8 100 75 100 L25 100 C11.2 100 0 77.6 0 50 C0 22.4 11.2 0 25 0 Z', aspect: 0.4 },
  arrow: { name: 'Arrow', d: 'M0 32 L58 32 L58 0 L100 50 L58 100 L58 68 L0 68 Z', aspect: 0.6 },
  chevron: { name: 'Chevron', d: 'M0 0 L55 0 L100 50 L55 100 L0 100 L45 50 Z' },
  plus: { name: 'Plus', d: 'M34 0 L66 0 L66 34 L100 34 L100 66 L66 66 L66 100 L34 100 L34 66 L0 66 L0 34 L34 34 Z' },
  burst: {
    name: 'Burst',
    d: 'M50 0 L58 9.8 L69.1 3.8 L72.8 15.9 L85.4 14.6 L84.1 27.2 L96.2 30.9 L90.2 42 L100 50 L90.2 58 L96.2 69.1 L84.1 72.8 L85.4 85.4 L72.8 84.1 L69.1 96.2 L58 90.2 L50 100 L42 90.2 L30.9 96.2 L27.2 84.1 L14.6 85.4 L15.9 72.8 L3.8 69.1 L9.8 58 L0 50 L9.8 42 L3.8 30.9 L15.9 27.2 L14.6 14.6 L27.2 15.9 L30.9 3.8 L42 9.8 Z',
  },
  sparkle: { name: 'Sparkle', d: 'M50 0 C54 36 64 46 100 50 C64 54 54 64 50 100 C46 64 36 54 0 50 C36 46 46 36 50 0 Z' },
  bolt: { name: 'Bolt', d: 'M64.3 0 L0 58 L42.9 58 L31 100 L100 38 L57.1 38 L76.2 0 Z', aspect: 1.3 },
  drop: { name: 'Drop', d: 'M50 0 C62 16 100 50 100 68 C100 86 77 100 50 100 C23 100 0 86 0 68 C0 50 38 16 50 0 Z', aspect: 1.25 },
  bubble: {
    name: 'Speech bubble',
    d: 'M18 0 L82 0 C92 0 100 8 100 18 L100 60 C100 70 92 78 82 78 L44 78 L22 100 L26 78 L18 78 C8 78 0 70 0 60 L0 18 C0 8 8 0 18 0 Z',
  },
  moon: { name: 'Moon', d: 'M100 0 C65.6 8 43.8 28 43.8 50 C43.8 72 65.6 92 100 100 C92.2 100 85.9 100 78.1 100 C34.4 100 0 78 0 50 C0 22 34.4 0 78.1 0 C85.9 0 92.2 0 100 0 Z', aspect: 1.55 },
} as const satisfies Record<string, ShapeOutline>

export type OutlineKind = keyof typeof OUTLINES

export const OUTLINE_KINDS = Object.keys(OUTLINES) as OutlineKind[]

export function isOutline(kind: string): kind is OutlineKind {
  return Object.prototype.hasOwnProperty.call(OUTLINES, kind)
}

/** The outline's steps, read once from its `d`. */
type Step = { op: 'M' | 'L'; x: number; y: number } | { op: 'C'; c: number[] } | { op: 'Z' }

const parsed = new Map<string, Step[]>()

export function outlineSteps(d: string): Step[] {
  const cached = parsed.get(d)
  if (cached) return cached
  const steps: Step[] = []
  const re = /([MLCZ])([^MLCZ]*)/g
  for (const m of d.matchAll(re)) {
    const op = m[1] as 'M' | 'L' | 'C' | 'Z'
    const n = (m[2] ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number)
    if (op === 'Z') steps.push({ op })
    else if (op === 'C') steps.push({ op, c: n.slice(0, 6) })
    else steps.push({ op, x: n[0] ?? 0, y: n[1] ?? 0 })
  }
  parsed.set(d, steps)
  return steps
}

type PathCtx = {
  beginPath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  bezierCurveTo(a: number, b: number, c: number, d: number, e: number, f: number): void
  closePath(): void
}

/** Traces the outline in a `w` x `h` box centred on 0, 0 (the caller fills it). */
export function traceOutline(ctx: PathCtx, kind: OutlineKind, w: number, h: number): void {
  const sx = w / 100
  const sy = h / 100
  const X = (x: number) => x * sx - w / 2
  const Y = (y: number) => y * sy - h / 2
  ctx.beginPath()
  for (const s of outlineSteps(OUTLINES[kind].d)) {
    if (s.op === 'M') ctx.moveTo(X(s.x), Y(s.y))
    else if (s.op === 'L') ctx.lineTo(X(s.x), Y(s.y))
    else if (s.op === 'C') {
      const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = s.c
      ctx.bezierCurveTo(X(a), Y(b), X(c), Y(d), X(e), Y(f))
    } else ctx.closePath()
  }
}

/** A small picture of the outline for menus and pickers: white, like the other shape icons. */
export function outlineIcon(kind: OutlineKind, fill = 'white'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="-8 -8 116 116">${outlineSvg(kind, fill)}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

/** The outline as an SVG path in a 100 x 100 box, at its own proportions (a pill is wide), centred. */
export function outlineSvg(kind: OutlineKind, fill: string): string {
  return `<path transform="${outlineTransform(kind)}" d="${OUTLINES[kind].d}" fill="${fill}"/>`
}

/** The SVG transform that shows an outline at its own proportions, centred in its 100 x 100 box. */
export function outlineTransform(kind: OutlineKind): string {
  const a: number = (OUTLINES[kind] as ShapeOutline).aspect ?? 1
  const sx = a > 1 ? 1 / a : 1
  const sy = a < 1 ? a : 1
  return `translate(${(100 - 100 * sx) / 2} ${(100 - 100 * sy) / 2}) scale(${sx} ${sy})`
}

/** Height over width for a new shape of this kind (1 for the first four). */
export function shapeAspect(kind: string): number {
  return isOutline(kind) ? ((OUTLINES[kind] as ShapeOutline).aspect ?? 1) : 1
}
