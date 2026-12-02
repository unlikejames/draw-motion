import type { Feel, MotionSettings, Path, PausePoint, Point, SpotMotion } from '../engine'
import type { Appearance } from '../engine'
import type { FormatId, GroupChild, MotionObject, Scene } from '../render/scene'
import { FORMAT_SIZES } from '../render/scene'
import { TEMPLATE_IMAGES_V2 as IMG } from './images'

/**
 * The four templates of 2 Dec (Figma "Richer redesign" 506:9269), one layout per format read from the Figma frames. The
 * stickers, patterns and shapes play their own loops on the spot (James, 2 Dec: "stickers, patterns and shadows should
 * animate"); the products ride paths. Positions are centres in scene pixels.
 */

type ImgKey = keyof typeof IMG
const round = (n: number) => Math.round(n * 100) / 100

const SERIF = 'DM Serif Display'

/** `fg` at `alpha` over `bg` (the canvas fill is one plain colour). */
function mix(fg: string, bg: string, alpha: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const a = p(fg)
  const b = p(bg)
  return '#' + a.map((v, i) => Math.round(v * alpha + (b[i] as number) * (1 - alpha)).toString(16).padStart(2, '0')).join('').toUpperCase()
}

const motion = (over: Partial<MotionSettings>): MotionSettings => ({ speed: 50, spacing: 0, loop: true, reverse: false, faceDirection: false, smoothness: 0, ...over })

/** The speed for a moving time of `seconds` (moving time ms = 10000 − speed × 98). */
const speedFor = (seconds: number) => Math.min(100, Math.max(0, Math.round((10000 - seconds * 1000) / 98)))

/** Builds a scene bottom layer first; the first path of a Scene draws on top, so the list is turned round at the end. */
class Layers {
  private list: { path: Path; objects: MotionObject[] }[] = []
  private n = 0

  /** Something that stays where it is (optionally playing a loop). */
  spot(at: Point, object: Omit<MotionObject, 'id' | 'pathId'> & { name: string }, loop?: SpotMotion, look?: Appearance): void {
    const id = `t${++this.n}`
    const path: Path = { id: `p-${id}`, points: [{ ...at }, { ...at }], pauses: [], feel: 'steady', motion: motion({ spacing: 0 }), spot: true, name: object.name }
    this.list.push({ path, objects: [{ ...object, id, pathId: path.id, ...(loop ? { spot: loop } : {}), ...(look ? { look } : {}) } as MotionObject] })
  }

  /** A path with objects riding it, in train order. */
  ride(points: Point[], feel: Feel, m: Partial<MotionSettings>, pauses: PausePoint[], objects: (Omit<MotionObject, 'id' | 'pathId'> & { name: string })[], name?: string): void {
    const id = `p-ride-${++this.n}`
    // no name: a template's paths read Path 1, Path 2… like the user's own, until renamed (James, 2 Dec)
    void name
    const path: Path = { id, points, pauses, feel, motion: motion(m), showLine: true }
    this.list.push({ path, objects: objects.map((o, i) => ({ ...o, id: `r${this.n}-${i}`, pathId: id }) as MotionObject) })
  }

  /**
   * A word that slides into place on a short straight path of its own (James, 2 Dec: text comes in on paths, from either
   * side), from a whole scene width away, after `delay` seconds; it plays once and stays.
   */
  slideIn(to: Point, object: Omit<MotionObject, 'id' | 'pathId'> & { name: string }, from: 'left' | 'right', delay: number, sceneWidth: number): void {
    const start = { x: to.x + (from === 'left' ? -sceneWidth : sceneWidth), y: to.y }
    this.ride([start, { ...to }], 'glide', { speed: speedFor(0.9), loop: false }, delay > 0 ? [{ at: 0, seconds: delay }] : [], [object])
  }

  scene(width: number, height: number, background: Scene['background']): Scene {
    const top = [...this.list].reverse()
    return { width, height, background, paths: top.map((l) => l.path), objects: top.flatMap((l) => l.objects) }
  }
}

/** A background picture covering the whole scene (cut at the sides or top, never short of an edge). */
function cover(key: ImgKey, W: number, H: number) {
  const img = IMG[key]
  const k = Math.max(W / img.width, H / img.height) * 1.02
  return pic(key, 'Background glow', img.width * k, img.height * k)
}

/** An image whose longer side is `long` (or exactly `w` × `h` when both are given). */
function pic(key: ImgKey, name: string, long: number, h?: number) {
  const img = IMG[key]
  const k = long / Math.max(img.width, img.height)
  return { kind: 'image' as const, imageId: img.id, width: round(h === undefined ? img.width * k : long), height: round(h ?? img.height * k), name }
}
/** An image `w` wide, its height kept in proportion. */
function picW(key: ImgKey, name: string, w: number) {
  const img = IMG[key]
  return { kind: 'image' as const, imageId: img.id, width: round(w), height: round((img.height * w) / img.width), name }
}
function text(t: string, size: number, fill: string, opts: { serif?: boolean; italic?: boolean; weight?: number; name?: string; rotation?: number; maxWidth?: number; align?: 'left' | 'center' | 'right' } = {}) {
  return {
    kind: 'text' as const,
    text: t,
    fontSize: size,
    fontWeight: opts.weight ?? (opts.serif ? 400 : 500),
    fill,
    fontFamily: opts.serif ? SERIF : 'Inter',
    ...(opts.italic ? { fontStyle: 'italic' as const } : {}),
    ...(opts.rotation ? { rotation: opts.rotation } : {}),
    ...(opts.maxWidth ? { maxWidth: opts.maxWidth } : {}),
    ...(opts.align ? { textAlign: opts.align } : {}),
    name: opts.name ?? t,
  }
}
/** The soft shadow under a product, for an ellipse `w` wide (the picture carries its blur round it). */
const shadow = (w: number) => picW('shadow', 'Shadow', (w * IMG.shadow.width) / 600)

const SLOW_SPIN: SpotMotion = { kind: 'spin', speed: 'slow' }
const SWAY: SpotMotion = { kind: 'sway', speed: 'slow', strength: 'subtle' }
const BREATHE: SpotMotion = { kind: 'breathe', speed: 'slow', strength: 'subtle' }
const BOB: SpotMotion = { kind: 'bob', speed: 'slow', strength: 'subtle' }
const SHINE: SpotMotion = { kind: 'shine', speed: 'normal' }

/** A starburst sticker: the burst turns slowly, the words sway on it. `s` scales the Reel size. */
function sticker(L: Layers, at: Point, burst: ImgKey, words: string, wordsColour: string, size: number, rotation: number, s: number, maxWidth: number) {
  L.spot(at, pic(burst, 'Sticker', Math.max(IMG[burst].width, IMG[burst].height) * s), SLOW_SPIN)
  L.spot(at, text(words, Math.round(size), wordsColour, { weight: 700, rotation, maxWidth: maxWidth * s, name: 'Sticker words' }), SWAY)
}

// ---------------------------------------------------------------------------------------------------------------------
// 1 · Carousel — "New this week": three leather bags pass on one line; each stops under the arch.

function carousel(format: FormatId): Scene {
  const { width: W, height: H } = FORMAT_SIZES[format]
  const ink = '#1C1917'
  const L = new Layers()
  const f = {
    reel: { word: [540, 998, 620], arch: [540, 1005.8, 755.2, 928], shadow: [540, 1361.6, 512], line: 1080, bag: 560, step: 636, title: [261, 150, 232.5, 704], top: 28, sticker: [877.6, 772.8, 1, 34], pill: [540, 1606, 1, 44], note: [1682, 30] },
    post: { word: [540, 718, 620], arch: [540, 739.7, 613.6, 754], shadow: [540, 1028.8, 416], line: 800, bag: 460, step: 618, title: [166, 120, 294, 671.5], top: 28, sticker: [822.4, 550.4, 1, 34], pill: [540, 1186, 1, 44], note: null },
    wide: { word: [960, 564, 560], arch: [960, 582, 590, 725], shadow: [960, 860, 400], line: 640, bag: 450, step: 625, title: [146, 120, 714, 1091.5], top: 26, sticker: [1228.3, 400, 0.885, 30], pill: [960, 968, 0.818, 36], note: [1029, 26] },
  }[format]
  const [wx, wy, wsize] = f.word as [number, number, number]
  L.spot({ x: wx, y: wy }, text('BAGS', wsize, '#E2CFB8', { serif: true, name: 'Big word' }), BREATHE)
  const [ax, ay, aw, ah] = f.arch as [number, number, number, number]
  L.spot({ x: ax, y: ay }, pic('arch', 'Arch', aw, ah))
  const [sx, sy, sw] = f.shadow as [number, number, number]
  L.spot({ x: sx, y: sy }, shadow(sw))
  // the bags step along like a carousel (Figma 506:9277-9279): one waits in the arch, one each side, then all glide one
  // place on together. Four stops a quarter of the line apart (left, centre, right, off the right edge, which wraps to off
  // the left), the same hold at each, and four bags each a quarter of a lap apart, so they all stop at once.
  const step = f.step as number
  const speed = speedFor(2.8)
  const moving = 10000 - speed * 98
  const hold = 1.2
  L.ride(
    [{ x: W / 2 - 2 * step, y: f.line }, { x: W / 2 + 2 * step, y: f.line }],
    'glide',
    { speed, spacing: Math.round((0.25 + (hold * 1000) / moving) * 10000) / 100, loop: true },
    [0.25, 0.5, 0.75, 1].map((at) => ({ at, seconds: hold })),
    [pic('bagOlive', 'Olive bag', f.bag), pic('bagBlack', 'Black bag', f.bag), pic('bagTan', 'Tan bag', f.bag), pic('bagOlive', 'Olive bag', f.bag)],
    'Bags',
  )
  const [ty, ts, newX, weekX] = f.title as [number, number, number, number]
  L.slideIn({ x: newX, y: ty }, text('New', ts, ink, { serif: true, name: 'Title' }), 'left', 0.1, W)
  L.slideIn({ x: weekX, y: ty }, text('this week', ts, ink, { serif: true, italic: true, name: 'Title (italic)' }), 'right', 0.35, W)
  const soft = mix(ink, '#F7F0E7', 0.6)
  L.spot({ x: format === 'wide' ? 223 : 235, y: 70 }, text('No. 04 — Leather goods', f.top, soft), undefined, { startAt: 0.6, enter: 'fade', enterDuration: 0.5 })
  L.spot({ x: format === 'wide' ? W - 154 : 919, y: 70 }, text('Made by hand', f.top, soft), undefined, { startAt: 0.6, enter: 'fade', enterDuration: 0.5 })
  const [kx, ky, ks, kw] = f.sticker as [number, number, number, number]
  sticker(L, { x: kx, y: ky }, 'burstHandmade', 'HAND MADE', '#F7F0E7', kw, -12, ks, 120)
  const [px, py, ps, pt] = f.pill as [number, number, number, number]
  const children: GroupChild[] = [
    { ...pic('pill', 'Pill', IMG.pill.width * ps, IMG.pill.height * ps), id: 'pill-bg', pathId: '', at: { x: 0, y: 0 } } as GroupChild,
    { ...text('From $45', pt, '#F7F0E7', { weight: 700, name: 'Price' }), id: 'pill-price', pathId: '', at: { x: 0, y: 0 } } as GroupChild,
  ]
  // the price pill stamps down, then a shine crosses it every few seconds (In: Stamp, Loop: Shine)
  L.spot({ x: px, y: py }, { kind: 'group', children, name: 'Price pill' } as Omit<MotionObject, 'id' | 'pathId'> & { name: string }, SHINE, { startAt: 1, enter: 'stamp', enterDuration: 0.5 })
  if (f.note) L.spot({ x: W / 2, y: f.note[0] as number }, text('Free delivery this week', f.note[1] as number, mix(ink, '#E8D8C3', 0.7)), undefined, { startAt: 1.5, enter: 'fade', enterDuration: 0.5 })
  return L.scene(W, H, { kind: 'linear', angle: 180, from: '#F7F0E7', to: '#E8D8C3' })
}

// ---------------------------------------------------------------------------------------------------------------------
// 2 · Drop — "Fresh kicks": the sneaker drops into the gap between the words, bounces and holds; the price pops in.

function drop(format: FormatId): Scene {
  const { width: W, height: H } = FORMAT_SIZES[format]
  const cream = '#FFF3E8'
  const L = new Layers()
  const f = {
    reel: { fresh: [540, 430, 300], kicks: [546, 1430, 300], fall: [540, 995], shoe: 893, shadow: [540, 1223, 675], sticker: [175, 233.2, 1, 46], checker: [1660, 1], price: [148, 1785, 110], sizes: [922, 1798, 32] },
    post: { fresh: [540, 218, 230], kicks: [544, 978, 230], fall: [540, 675], shoe: 711, shadow: [540, 860, 555], sticker: [140, 199.9, 0.857, 40], checker: [1214, 0.85], price: [124, 1080, 80], sizes: [934, 1093, 28] },
    wide: { fresh: [355, 417, 250], kicks: [1613, 417, 250], fall: [960, 570], shoe: 596, shadow: [960, 722, 450], sticker: [1680, 239.9, 0.857, 40], checker: [964, 0.85], price: [132, 785, 90], sizes: [1667, 802, 30] },
  }[format]
  // the radial glow of the background, and the tilted words pattern drifting slowly over it
  L.spot({ x: W / 2, y: H / 2 }, cover('bgDrop', W, H))
  // the faded words stay still, exactly as in Figma (James, 2 Dec: the drifting copy looked off)
  const pattern = format === 'reel' ? 'patternReel' : format === 'post' ? 'patternPost' : 'patternWide'
  L.spot({ x: W / 2, y: H / 2 }, pic(pattern, 'Words pattern', IMG[pattern].width, IMG[pattern].height))
  const [fx, fy, fs] = f.fresh as [number, number, number]
  L.slideIn({ x: fx, y: fy }, text('Fresh', fs, cream, { serif: true }), 'left', 0, W)
  const [kx, ky, ks] = f.kicks as [number, number, number]
  L.slideIn({ x: kx, y: ky }, text('kicks', ks, cream, { serif: true, italic: true }), 'right', 0.3, W)
  const [sx, sy, sw] = f.shadow as [number, number, number]
  L.spot({ x: sx, y: sy }, shadow(sw), undefined, { startAt: 1, enter: 'fade', enterDuration: 0.4 })
  const [cx, cy] = f.fall as [number, number]
  L.ride([{ x: cx, y: -120 }, { x: cx, y: cy }], 'bounce', { speed: speedFor(1.4), loop: true }, [{ at: 1, seconds: 2.6 }], [pic('sneaker', 'Sneaker', f.shoe)], 'Drop')
  const [cyy, cs] = f.checker as [number, number]
  L.spot({ x: W / 2, y: cyy }, pic('checker', 'Checker strip', IMG.checker.width * cs, IMG.checker.height * cs))
  const [px, py, ps] = f.price as [number, number, number]
  L.spot({ x: px, y: py }, text('$60', ps, cream, { serif: true, name: 'Price' }), undefined, { startAt: 1.4, enter: 'stamp', enterDuration: 0.5 })
  const [zx, zy, zs] = f.sizes as [number, number, number]
  L.spot({ x: zx, y: zy }, text(format === 'wide' ? 'Sizes 36–46 · Free delivery' : 'Sizes 36–46 Free delivery', zs, cream, { maxWidth: format === 'wide' ? undefined : zs * 6.4, align: 'right', name: 'Details' }), undefined, { startAt: 1.7, enter: 'type', enterDuration: 0.8 })
  const [tx, ty, ts, tw] = f.sticker as [number, number, number, number]
  sticker(L, { x: tx, y: ty }, 'burstNewdrop', 'NEW DROP', '#1C1917', tw, 12, ts, 150)
  return L.scene(W, H, '#EE4710')
}

// ---------------------------------------------------------------------------------------------------------------------
// 3 · Orbit — "Glow Studio": three skincare products circle the name; sparkles twinkle, the glow breathes.

function orbit(format: FormatId): Scene {
  const { width: W, height: H } = FORMAT_SIZES[format]
  const ink = '#1F2A1F'
  const L = new Layers()
  const f = {
    reel: { c: [540, 900], glow: 555, r: 370, ring: [740, 860], product: 281, drop: 122, shadow: 174, glowTitle: [847, 955, 132], sticker: [925.1, 250, 1, 48], line: [1537, 64], url: [1617, 30], sparkles: [[162, 230.4, 60], [918, 384, 44], [108, 1152, 40], [972, 1305.6, 64], [324, 1689.6, 36]] },
    post: { c: [540, 630], glow: 495, r: 330, ring: [660, 780], product: 242, drop: 105, shadow: 150, glowTitle: [585, 677, 112], sticker: [918.2, 190, 0.846, 40], line: [1180, 52], url: [1239, 26], sparkles: [[162, 162, 60], [918, 270, 44], [108, 810, 40], [972, 918, 64], [324, 1188, 36]] },
    wide: { c: [960, 520], glow: 465, r: 310, ring: [620, 740], product: 231, drop: 101, shadow: 144, glowTitle: [477, 563, 104], sticker: [1698.2, 200, 0.846, 40], line: [978, 48], url: [1039, 26], sparkles: [[288, 129.6, 54], [1632, 216, 39.6], [192, 648, 36], [1728, 734.4, 57.6], [576, 950.4, 32.4]] },
  }[format]
  const [cx, cy] = f.c as [number, number]
  L.spot({ x: W / 2, y: H / 2 }, cover('bgOrbit', W, H))
  L.spot({ x: cx, y: cy }, picW('glow', 'Glow', (f.glow * IMG.glow.width) / 555), BREATHE)
  const [ri, ro] = f.ring as [number, number]
  L.spot({ x: cx, y: cy }, picW('ringOuter', 'Outer ring', (ro * IMG.ringOuter.width) / 860), { kind: 'breathe', speed: 'slow', strength: 'subtle' })
  L.spot({ x: cx, y: cy }, picW('ringInner', 'Inner ring', (ri * IMG.ringInner.width) / 740))
  ;(f.sparkles as number[][]).forEach(([x, y, s], i) => L.spot({ x: x as number, y: y as number }, pic('sparkle', 'Sparkle', s as number), i % 2 === 0 ? { kind: 'breathe', speed: 'normal', strength: 'strong' } : { kind: 'spin', speed: 'slow' }))
  const [gy, sy2, gs] = f.glowTitle as [number, number, number]
  L.slideIn({ x: cx, y: gy }, text('Glow', gs, ink, { serif: true, name: 'Name' }), 'left', 0.1, W)
  L.slideIn({ x: cx, y: sy2 }, text('Studio', gs, ink, { serif: true, italic: true, name: 'Name (italic)' }), 'right', 0.35, W)
  // each product carries its own soft shadow, so the shadow travels with it round the circle
  const withShadow = (key: ImgKey, name: string) => ({
    kind: 'group' as const,
    name,
    children: [
      { ...shadow(f.shadow), id: `${key}-shadow`, pathId: '', at: { x: 0, y: f.drop } } as GroupChild,
      { ...pic(key, name, f.product), id: `${key}-pic`, pathId: '', at: { x: 0, y: 0 } } as GroupChild,
    ],
  })
  const circle = Array.from({ length: 49 }, (_, i) => {
    const a = -Math.PI / 2 + (i / 48) * Math.PI * 2
    return { x: round(cx + f.r * Math.cos(a)), y: round(cy + f.r * Math.sin(a)) }
  })
  L.ride(circle, 'steady', { speed: speedFor(8), spacing: 33, loop: true }, [], [withShadow('serum', 'Serum'), withShadow('creamJar', 'Cream jar'), withShadow('lipOil', 'Lip oil')] as never, 'Orbit')
  const [kx, ky, ks, kw] = f.sticker as [number, number, number, number]
  sticker(L, { x: kx, y: ky }, 'burstOff', '20% OFF', '#E9F0DF', kw, -10, ks, 120)
  L.spot({ x: W / 2, y: f.line[0] as number }, text('New skincare range', f.line[1] as number, ink, { serif: true, italic: true }), undefined, { startAt: 0.9, enter: 'blur', enterDuration: 0.6 })
  L.spot({ x: W / 2, y: f.url[0] as number }, text('glowstudio.shop', f.url[1] as number, mix(ink, '#A9B79C', 0.65)), undefined, { startAt: 1.4, enter: 'type', enterDuration: 0.8 })
  return L.scene(W, H, '#B5C2A8')
}

// ---------------------------------------------------------------------------------------------------------------------
// 4 · Winding rise — "Juicy burgers": the burger winds up from below on an S, growing, and holds; the price sticker pops in.

function windingRise(format: FormatId): Scene {
  const { width: W, height: H } = FORMAT_SIZES[format]
  const ink = '#2B1608'
  const L = new Layers()
  const f = {
    reel: { zig: [[540, 1463]], juicy: [539, 370, 240], burgers: [547, 592, 210], end: [540, 1000], left: 425, right: 655, bottom: 2060, burger: 680, shadow: [540, 1319, 593], sticker: [906.1, 1167.2, 1, 48], order: [540, 1645, 34], grill: [229, 68, 28] },
    post: { zig: [[540, 1153]], juicy: [539, 175, 180], burgers: [545, 343, 160], end: [540, 780], left: 430, right: 650, bottom: 1470, burger: 540, shadow: [540, 1032, 468], sticker: [831.9, 912, 0.852, 40], order: [540, 1255, 28], grill: [229, 68, 28] },
    wide: { zig: [[540, 897], [1620, 897]], juicy: [358, 357, 220], burgers: [440, 556, 200], end: [1360, 560], left: 1245, right: 1475, bottom: 1250, burger: 600, shadow: [1360, 845.6, 530], sticker: [1687.3, 709.6, 0.889, 42], order: [297, 782, 30], grill: [217, 66, 26] },
  }[format]
  ;(f.zig as number[][]).forEach(([x, y]) => L.spot({ x: x as number, y: y as number }, pic('zigzag', 'Zigzag pattern', IMG.zigzag.width), BOB))
  L.spot({ x: f.grill[0] as number, y: f.grill[1] as number }, text('Grill house · Since 2019', f.grill[2] as number, mix(ink, '#FFC21F', 0.7)), undefined, { startAt: 0.6, enter: 'fade', enterDuration: 0.5 })
  L.slideIn({ x: f.juicy[0] as number, y: f.juicy[1] as number }, text('Juicy', f.juicy[2] as number, ink, { serif: true }), 'left', 0.1, W)
  L.slideIn({ x: f.burgers[0] as number, y: f.burgers[1] as number }, text('burgers', f.burgers[2] as number, ink, { serif: true, italic: true }), 'right', 0.35, W)
  const [sx, sy, sw] = f.shadow as [number, number, number]
  L.spot({ x: sx, y: sy }, shadow(sw), undefined, { startAt: 1.8, enter: 'fade', enterDuration: 0.5 })
  const [ex, ey] = f.end as [number, number]
  const rise = (y: number) => ey + (f.bottom - ey) * y
  const keys = [
    { x: ex, y: f.bottom },
    { x: f.right, y: rise(0.75) },
    { x: f.left, y: rise(0.42) },
    { x: ex + (f.right - ex) * 0.5, y: rise(0.18) },
    { x: ex, y: ey },
  ]
  L.ride(curve(keys), 'glide', { speed: speedFor(2.2), loop: true }, [{ at: 1, seconds: 2.3 }], [pic('burger', 'Burger', f.burger)], 'Rise')
  const [kx, ky, ks, kw] = f.sticker as [number, number, number, number]
  L.spot({ x: kx, y: ky }, pic('burstEach', 'Sticker', Math.max(IMG.burstEach.width, IMG.burstEach.height) * ks), SLOW_SPIN, { startAt: 2, enter: 'stamp', enterDuration: 0.5 })
  L.spot({ x: kx, y: ky }, text('$12 each', kw, '#FFF3E0', { weight: 700, rotation: -10, maxWidth: 130 * ks, name: 'Sticker words' }), SWAY, { startAt: 2, enter: 'stamp', enterDuration: 0.5 })
  L.spot({ x: f.order[0] as number, y: f.order[1] as number }, text('Order now · Open till 11pm', f.order[2] as number, ink), undefined, { startAt: 2.4, enter: 'type', enterDuration: 0.9 })
  return L.scene(W, H, { kind: 'linear', angle: 180, from: '#FFC21F', to: '#F2A900' })
}

/** A smooth curve through the key points (quadratic midpoint smoothing), flattened to points. */
function curve(keys: readonly Point[], steps = 16): Point[] {
  const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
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

export const V2_BUILDERS = { carousel, drop, orbit, windingRise } as const
