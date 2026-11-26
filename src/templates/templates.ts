import type { Feel, MotionSettings, Path, PausePoint, Point } from '../engine'
import { FORMAT_SIZES } from '../render/scene'
import type { FormatId, MotionObject, Scene } from '../render/scene'
import { TEMPLATE_IMAGES } from './images'

/**
 * The templates of the start screen (Figma 00 "Start with a template" 78:636), as data only (R2.1): paths are plain point
 * lists (no editable points), with their objects, feel, motion settings and pauses, laid out for each format.
 */
export type TemplateId = 'blank' | 'product-reveal' | 'price-tag-drop' | 'phone-slide-in' | 'logo-pop'

export interface TemplateInfo {
  id: TemplateId
  /** The card's name (Figma 78:645 and the others). */
  name: string
  /** The line under it (Figma v8 310:620, 310:644, 310:666, 310:687, 310:710). */
  line: string
  /** The preview card's background (Figma 78:638, 78:650, 78:670, 78:689, 78:704). */
  card: string
  /** The line about it in the New scene window (Figma 90:1203 gives Product reveal's; the others are written to match). */
  about: string
}

export const TEMPLATES: readonly TemplateInfo[] = [
  { id: 'blank', name: 'Blank canvas', line: 'Draw your own path', card: '#292524', about: 'An empty scene. Draw a path and drop in what moves.' },
  {
    id: 'product-reveal',
    name: 'Product reveal',
    line: '3s · Plays once',
    card: '#2B2724',
    about: 'Swoops in on a curved path and lands centre stage. Swap the shoe for your product photo.',
  },
  { id: 'price-tag-drop', name: 'Price-tag drop', line: '2s · Loops', card: '#EDE7FF', about: 'A price tag drops in on its string and bounces to a stop. Type your own price.' },
  { id: 'phone-slide-in', name: 'Phone slide-in', line: '2.5s · Loops', card: '#FDE9D7', about: 'A phone slides in from the left and settles in the middle. Swap in your app or shop.' },
  { id: 'logo-pop', name: 'Logo pop', line: '1.5s · Loops', card: '#FEF3C7', about: 'Your logo bobs in the middle with a bounce. Change the word and the colour.' },
]

/** The speed for a moving time of `seconds` (tech.md: moving time ms = 10000 − speed × 98), rounded to a whole step. */
export function speedFor(seconds: number): number {
  return Math.min(100, Math.max(0, Math.round((10000 - seconds * 1000) / 98)))
}

interface Size {
  width: number
  height: number
}

const motion = (over: Partial<MotionSettings>): MotionSettings => ({
  speed: 50,
  spacing: 0,
  loop: false,
  reverse: false,
  faceDirection: false,
  smoothness: 0,
  ...over,
})

function path(id: string, points: Point[], feel: Feel, m: Partial<MotionSettings>, pauses: PausePoint[] = []): Path {
  return { id, points, pauses, feel, motion: motion(m), showLine: true }
}

/** A smooth curve through the key points (quadratic midpoint smoothing), flattened to points. */
function curveThrough(keys: readonly Point[], steps = 16): Point[] {
  if (keys.length < 3) return keys.map((p) => ({ ...p }))
  const out: Point[] = [{ ...(keys[0] as Point) }]
  for (let i = 1; i < keys.length - 1; i++) {
    const a = i === 1 ? (keys[0] as Point) : mid(keys[i - 1] as Point, keys[i] as Point)
    const c = i === keys.length - 2 ? (keys[i + 1] as Point) : mid(keys[i] as Point, keys[i + 1] as Point)
    const b = keys[i] as Point
    for (let k = 1; k <= steps; k++) {
      const t = k / steps
      const u = 1 - t
      out.push({ x: round(u * u * a.x + 2 * u * t * b.x + t * t * c.x), y: round(u * u * a.y + 2 * u * t * b.y + t * t * c.y) })
    }
  }
  return out
}
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const round = (n: number) => Math.round(n * 100) / 100

/** A circle of `r` round `c`, starting at the top, clockwise, closed. */
function circlePoints(c: Point, r: number, n = 48): Point[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2
    return { x: round(c.x + r * Math.cos(a)), y: round(c.y + r * Math.sin(a)) }
  })
}

function image(id: string, pathId: string, key: keyof typeof TEMPLATE_IMAGES, longSide: number, name: string): MotionObject {
  const img = TEMPLATE_IMAGES[key]
  const k = longSide / Math.max(img.width, img.height)
  return { id, pathId, kind: 'image', imageId: img.id, width: round(img.width * k), height: round(img.height * k), name }
}

/** Product reveal (Figma 78:650): the sneaker rises along a soft S from the bottom left and lands in the middle; 3 s, once. */
function productReveal({ width: W, height: H }: Size): Scene {
  const short = Math.min(W, H)
  const keys = W >= H * 1.2
    ? [{ x: W * 0.12, y: H * 0.92 }, { x: W * 0.3, y: H * 0.62 }, { x: W * 0.42, y: H * 0.56 }, { x: W * 0.5, y: H * 0.47 }]
    : [{ x: W * 0.14, y: H * 0.94 }, { x: W * 0.4, y: H * 0.72 }, { x: W * 0.3, y: H * 0.58 }, { x: W * 0.5, y: H * 0.47 }]
  return {
    width: W,
    height: H,
    background: '#2B2724',
    paths: [path('reveal', curveThrough(keys), 'glide', { speed: speedFor(3) })],
    objects: [image('sneaker', 'reveal', 'sneaker', short * 0.86, 'Sneaker')],
  }
}

/** Price-tag drop (Figma 78:670): the tag falls on its string from the top and bounces to a stop; 2 s, loops. */
function priceTagDrop({ width: W, height: H }: Size): Scene {
  const tagHeight = Math.min(H * 0.46, W * 0.82)
  const x = W * 0.52
  return {
    width: W,
    height: H,
    background: '#EDE7FF',
    paths: [path('drop', [{ x, y: H * 0.04 + tagHeight * 0.1 }, { x, y: H * 0.58 }], 'bounce', { speed: speedFor(2), loop: true }, [{ at: 1, seconds: 0.6 }])],
    objects: [
      image('tag', 'drop', 'priceTag', tagHeight, 'Price tag'),
      { id: 'price', pathId: 'drop', kind: 'text', text: '₦45,000', fontSize: Math.round(tagHeight * 0.105), fontWeight: 800, fill: '#4A2E14', fontFamily: 'Inter', rotation: 6, name: 'Price' },
    ],
  }
}

/** Phone slide-in (Figma 78:689): the phone slides in from the left and settles in the middle; 2.5 s, loops. */
function phoneSlideIn({ width: W, height: H }: Size): Scene {
  const phoneHeight = Math.min(H * 0.7, W * 1.2)
  const y = H / 2
  return {
    width: W,
    height: H,
    background: '#FDE9D7',
    paths: [path('slide', [{ x: W * 0.12, y }, { x: W * 0.54, y }], 'zip', { speed: speedFor(2.5), loop: true }, [{ at: 1, seconds: 0.8 }])],
    objects: [image('phone', 'slide', 'phone', phoneHeight, 'Phone')],
  }
}

/** Logo pop (Figma 78:704): the sun and the round logo bob round a small circle in the middle, with a bounce; 1.5 s, loops. */
function logoPop({ width: W, height: H }: Size): Scene {
  const short = Math.min(W, H)
  const c = { x: W / 2, y: H / 2 }
  const burst = short * 0.82
  return {
    width: W,
    height: H,
    background: '#FEF3C7',
    paths: [path('pop', circlePoints(c, short * 0.05), 'bounce', { speed: speedFor(1.5), loop: true })],
    objects: [
      image('burst', 'pop', 'logoBurst', burst, 'Sun'),
      { id: 'logo-circle', pathId: 'pop', kind: 'shape', shape: 'circle', size: round(burst * 0.56), fill: '#6366F1', name: 'Circle' },
      { id: 'logo-text', pathId: 'pop', kind: 'text', text: 'LOGO', fontSize: Math.round(burst * 0.11), fontWeight: 800, fill: '#FFFFFF', fontFamily: 'Inter', name: 'Logo' },
    ],
  }
}

const builders: Record<TemplateId, (size: Size) => Scene> = {
  blank: ({ width, height }) => ({ width, height, background: '#FFFFFF', paths: [], objects: [] }),
  'product-reveal': productReveal,
  'price-tag-drop': priceTagDrop,
  'phone-slide-in': phoneSlideIn,
  'logo-pop': logoPop,
}

/** The format whose shape is closest to `size` (by aspect ratio), for Custom (R2.3). */
export function closestFormat(size: Size): FormatId {
  const ratio = size.width / size.height
  const ids: FormatId[] = ['reel', 'post', 'wide']
  let best: FormatId = 'post'
  let bestD = Infinity
  for (const id of ids) {
    const f = FORMAT_SIZES[id]
    const d = Math.abs(Math.log(ratio / (f.width / f.height)))
    if (d < bestD) {
      bestD = d
      best = id
    }
  }
  return best
}

/** The scene scaled by `k` and moved by `offset`, sized `size`. Objects scale with it. */
function fitInto(scene: Scene, size: Size, k: number, offset: Point): Scene {
  const at = (p: Point): Point => ({ x: round(p.x * k + offset.x), y: round(p.y * k + offset.y) })
  return {
    ...scene,
    width: size.width,
    height: size.height,
    paths: scene.paths.map((p) => ({ ...p, points: p.points.map(at) })),
    objects: scene.objects.map((o): MotionObject => {
      if (o.kind === 'image') return { ...o, width: round(o.width * k), height: round(o.height * k) }
      if (o.kind === 'shape') return o.height === undefined ? { ...o, size: round(o.size * k) } : { ...o, size: round(o.size * k), height: round(o.height * k) }
      return { ...o, fontSize: Math.max(8, Math.round(o.fontSize * k)) }
    }),
  }
}

/**
 * The template's scene for a format, or for a custom size: the closest format's layout scaled to fit and centred (R2.3).
 * Each call builds a fresh scene, so it can be the editor's starting document (R2.4).
 */
export function buildTemplate(id: TemplateId, format: FormatId | Size): Scene {
  if (typeof format === 'string') return builders[id](FORMAT_SIZES[format])
  const base = FORMAT_SIZES[closestFormat(format)]
  const k = Math.min(format.width / base.width, format.height / base.height)
  const offset = { x: (format.width - base.width * k) / 2, y: (format.height - base.height * k) / 2 }
  return fitInto(builders[id](base), format, k, offset)
}

/** The picture ids a scene uses that are template pictures (so the editor knows what to load). */
export function templateImageIds(scene: Scene): string[] {
  const ids = new Set<string>(Object.values(TEMPLATE_IMAGES).map((i) => i.id))
  return [...new Set(scene.objects.flatMap((o) => (o.kind === 'image' && ids.has(o.imageId) ? [o.imageId] : [])))]
}
