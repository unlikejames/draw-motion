import { angleAt, pointAt } from '../engine'
import type { AppearanceState, Pose, PreparedPath, SpotState } from '../engine'
import type { ImageStore } from './imageStore'
import type { GroupChild, MotionObject } from './scene'
import { isOutline, traceOutline } from './shapes'
import { objectPaint } from './fill'

/** Works with both a normal canvas and an OffscreenCanvas (used for export). */
export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

const PLACEHOLDER_FILL = '#D6D3D1'
const PLACEHOLDER_STROKE = '#A8A29E'

function drawPlaceholder(ctx: Ctx2D, width: number, height: number): void {
  ctx.fillStyle = PLACEHOLDER_FILL
  ctx.fillRect(-width / 2, -height / 2, width, height)
  ctx.strokeStyle = PLACEHOLDER_STROKE
  ctx.lineWidth = 4
  ctx.strokeRect(-width / 2, -height / 2, width, height)
}

function starPath(ctx: Ctx2D, size: number): void {
  const outer = size / 2
  const inner = outer * 0.5
  ctx.beginPath()
  for (let k = 0; k < 10; k++) {
    const r = k % 2 === 0 ? outer : inner
    const a = -Math.PI / 2 + (k * Math.PI) / 5
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (k === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
}

/** A group child's own loop at this moment (James, 2026-12-02: a sparkle can spin inside a price tag). */
export type ChildSpot = (child: MotionObject) => SpotState | undefined

function drawBody(ctx: Ctx2D, object: MotionObject, images: ImageStore, childSpot?: ChildSpot, letters = 1): void {
  switch (object.kind) {
    case 'image': {
      const entry = images.get(object.imageId)
      if (!entry) {
        drawPlaceholder(ctx, object.width, object.height)
        return
      }
      try {
        ctx.drawImage(entry.source, -object.width / 2, -object.height / 2, object.width, object.height)
      } catch {
        drawPlaceholder(ctx, object.width, object.height)
      }
      return
    }
    case 'shape': {
      const w = object.size
      const h = object.height ?? object.size
      ctx.fillStyle = objectPaint(ctx, object.fill, w, h)
      if (object.shape === 'circle') {
        ctx.beginPath()
        // a circle as before; another height makes an oval
        if (h === w) ctx.arc(0, 0, w / 2, 0, Math.PI * 2)
        else ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2)
        ctx.fill()
      } else if (object.shape === 'square') {
        ctx.fillRect(-w / 2, -h / 2, w, h)
      } else if (object.shape === 'triangle') {
        ctx.beginPath()
        ctx.moveTo(0, -h / 2)
        ctx.lineTo(w / 2, h / 2)
        ctx.lineTo(-w / 2, h / 2)
        ctx.closePath()
        ctx.fill()
      } else if (isOutline(object.shape)) {
        traceOutline(ctx, object.shape, w, h)
        ctx.fill()
      } else {
        if (h !== w) ctx.scale(1, h / w)
        starPath(ctx, w)
        ctx.fill()
      }
      return
    }
    case 'group': {
      // each child at its own place and turn, in order (a later child draws on top)
      for (const child of object.children) {
        ctx.save()
        try {
          const s = childSpot?.(child)
          ctx.translate(child.at.x + (s?.dx ?? 0), child.at.y + (s?.dy ?? 0))
          ctx.rotate(objectTurn(child) + (s?.angle ?? 0))
          if (s && s.scale !== 1) ctx.scale(s.scale, s.scale)
          drawBody(ctx, child, images)
        } finally {
          ctx.restore()
        }
      }
      return
    }
    case 'text': {
      ctx.font = textFont(object)
      ctx.textBaseline = 'middle'
      const lines = textLines(ctx, object)
      const align = object.textAlign ?? 'center'
      ctx.textAlign = align
      const block = Math.max(...lines.map((l) => widthOf(ctx, l, object.fontSize)))
      ctx.fillStyle = objectPaint(ctx, object.fill, block, lines.length * object.fontSize * TEXT_LINE_HEIGHT)
      const x = align === 'left' ? -block / 2 : align === 'right' ? block / 2 : 0
      if (letters < 1) {
        // Type: the first letters only, each line where the whole line would sit (nothing shifts as letters arrive)
        const total = lines.reduce((n, l) => n + [...l].length, 0)
        let left = Math.round(Math.max(0, letters) * total)
        const lh = object.fontSize * TEXT_LINE_HEIGHT
        ctx.textAlign = 'left'
        lines.forEach((line, k) => {
          const chars = [...line]
          const shown = chars.slice(0, Math.max(0, Math.min(chars.length, left))).join('')
          left -= chars.length
          if (!shown) return
          const full = widthOf(ctx, line, object.fontSize)
          const start = align === 'left' ? x : align === 'right' ? x - full : x - full / 2
          ctx.fillText(shown, start, (k - (lines.length - 1) / 2) * lh)
        })
        return
      }
      if (lines.length === 1) {
        ctx.fillText(lines[0] ?? '', x, 0)
        return
      }
      const lh = object.fontSize * TEXT_LINE_HEIGHT
      lines.forEach((line, k) => ctx.fillText(line, x, (k - (lines.length - 1) / 2) * lh))
      return
    }
  }
}

/** Line height of a wrapped text, as a multiple of its font size. */
export const TEXT_LINE_HEIGHT = 1.15

/** The width of `text` in the current font; a context that cannot measure (a test stand-in) gets a rough estimate. */
function widthOf(ctx: Ctx2D, text: string, fontSize: number): number {
  const w = (ctx.measureText?.(text) as { width?: number } | undefined)?.width
  return typeof w === 'number' && Number.isFinite(w) ? w : text.length * fontSize * 0.58
}

/**
 * The lines a text is drawn in: wrapped to `maxWidth` at spaces (a word longer than the width
 * stays on a line of its own). Without either it is the text as it is, on one line. The font must already be set.
 */
export function textLines(ctx: Ctx2D, object: { text: string; fontSize: number; maxWidth?: number }): string[] {
  const text = object.text
  const limit = object.maxWidth
  if (limit === undefined || !(limit > 0)) return [text]
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (line && widthOf(ctx, next, object.fontSize) > limit) {
      lines.push(line)
      line = word
    } else line = next
  }
  lines.push(line)
  return lines
}

/** The box an object fills, centred on its pose, in scene pixels (a wipe reveals this box). */
export function objectSize(ctx: Ctx2D, object: MotionObject): { width: number; height: number } {
  if (object.kind === 'group') {
    const b = groupBounds(ctx, object.children)
    return { width: b.right - b.left, height: b.bottom - b.top }
  }
  if (object.kind === 'image') return { width: object.width, height: object.height }
  if (object.kind === 'shape') return { width: object.size, height: object.height ?? object.size }
  ctx.font = textFont(object)
  const lines = textLines(ctx, object)
  const width = Math.max(...lines.map((l) => widthOf(ctx, l, object.fontSize)))
  return { width, height: object.fontSize * (lines.length === 1 ? 1.2 : TEXT_LINE_HEIGHT * lines.length) }
}

/**
 * The canvas font for a text: its family first, then Inter (bundled), so a font that has not loaded (or cannot load, offline)
 * is drawn in Inter (R5.10). Quotes and backslashes are dropped from the name so it stays one safe CSS string.
 */
export function textFont(object: { fontWeight: number; fontSize: number; fontFamily?: string; fontStyle?: 'italic' }): string {
  const family = (object.fontFamily ?? '').replace(/["\\]/g, '').trim()
  const stack = family && family !== 'Inter' ? `"${family}", Inter, sans-serif` : 'Inter, sans-serif'
  return `${object.fontStyle === 'italic' ? 'italic ' : ''}${object.fontWeight} ${object.fontSize}px ${stack}`
}

/** The object's own extra turn, in radians (0 when it has none or a bad number). */
export function objectTurn(object: MotionObject): number {
  const deg = object.rotation ?? 0
  return Number.isFinite(deg) ? (deg * Math.PI) / 180 : 0
}

/**
 * Draws one object, centred on its pose. It turns along the path when it faces its direction (its own setting, or the
 * path's when it has none: `facing`), plus its own Rotate. `look`: its opacity, scale and wipe at this moment. Never throws.
 */
export function drawObject(ctx: Ctx2D, object: MotionObject, pose: Pose, images: ImageStore, facing = true, look?: AppearanceState, spot?: SpotState, childSpot?: ChildSpot, along?: Along): void {
  if (object.kind === 'text' && object.curve && along && along.prepared.total > 0) {
    ctx.save()
    try {
      drawCurvedText(ctx, object, pose, along, look, spot)
    } catch {
      // a bad object must not stop the rest of the frame
    } finally {
      ctx.restore()
    }
    return
  }
  ctx.save()
  try {
    // on the spot: a nudge on screen (Bob), then an extra turn (Spin, Sway) and size (Breathe) around its own centre
    ctx.translate(pose.x + (spot?.dx ?? 0), pose.y + (spot?.dy ?? 0))
    const turn = (facing ? pose.angle : 0) + objectTurn(object) + (spot?.angle ?? 0)
    ctx.rotate(turn)
    if (spot && spot.scale !== 1) ctx.scale(spot.scale, spot.scale)
    if (look) {
      if (look.opacity !== 1) ctx.globalAlpha = look.opacity
      if (look.turn) ctx.rotate(look.turn)
      if (look.scale !== 1) ctx.scale(look.scale, look.scale)
      // Blur: soft as it arrives (a context without filters draws it sharp)
      if (look.blur && look.blur > 0.2 && 'filter' in ctx) ctx.filter = `blur(${look.blur.toFixed(1)}px)`
      if (look.wipe.left < 1 || look.wipe.up < 1) {
        // a wipe shows part of the object's own box: from its left edge, or from its bottom edge upwards
        const { width, height } = objectSize(ctx, object)
        ctx.beginPath()
        ctx.rect(-width / 2 - 2, height / 2 - (height + 4) * look.wipe.up, (width + 4) * look.wipe.left, (height + 4) * look.wipe.up)
        ctx.clip()
      }
    }
    if (spot?.shine !== undefined) drawShining(ctx, object, images, spot.shine, childSpot)
    else drawBody(ctx, object, images, childSpot, look?.letters ?? 1)
  } catch {
    // A bad object must not stop the rest of the frame.
  } finally {
    ctx.restore()
  }
}

/**
 * Shine (a Loop): the object, with a soft band of light crossing it, `at` 0 (left) to 1 (right). Drawn on a canvas of its
 * own so the light only falls on the object; where there is no such canvas the object is drawn as it is.
 */
function drawShining(ctx: Ctx2D, object: MotionObject, images: ImageStore, at: number, childSpot?: ChildSpot): void {
  const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null
  const scale = m ? Math.hypot(m.a, m.b) : 0
  const make = (w: number, h: number): OffscreenCanvas | HTMLCanvasElement | null =>
    typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: w, height: h }) : null
  // the box it covers (a group's children may sit off its centre)
  const b = object.kind === 'group' ? groupBounds(ctx, object.children) : (() => {
    const { width: w, height: h } = objectSize(ctx, object)
    return { left: -w / 2, top: -h / 2, right: w / 2, bottom: h / 2 }
  })()
  const width = b.right - b.left
  const height = b.bottom - b.top
  const ox = (b.left + b.right) / 2
  const oy = (b.top + b.bottom) / 2
  const pad = 4
  const pw = Math.ceil((width + pad * 2) * scale)
  const ph = Math.ceil((height + pad * 2) * scale)
  const canvas = scale > 0 && pw > 0 && ph > 0 && pw * ph < 16_000_000 ? make(pw, ph) : null
  const oc = canvas?.getContext('2d') as Ctx2D | null | undefined
  if (!canvas || !oc) {
    drawBody(ctx, object, images, childSpot)
    return
  }
  oc.setTransform(scale, 0, 0, scale, pw / 2 - ox * scale, ph / 2 - oy * scale)
  drawBody(oc, object, images, childSpot)
  oc.translate(ox, oy)
  // the band: a slanted white streak, soft at its edges, from just off the left to just off the right
  oc.globalCompositeOperation = 'source-atop'
  const band = Math.max(height * 0.6, width * 0.18)
  const cx = -width / 2 - band + at * (width + band * 2)
  const g = oc.createLinearGradient(cx - band / 2, 0, cx + band / 2, 0)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(0.5, 'rgba(255,255,255,0.75)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  oc.save()
  oc.translate(cx, 0)
  oc.transform(1, 0, -0.35, 1, 0, 0)
  oc.translate(-cx, 0)
  oc.fillStyle = g
  oc.fillRect(cx - band / 2, -height / 2 - pad, band, height + pad * 2)
  oc.restore()
  ctx.drawImage(canvas as CanvasImageSource, ox - width / 2 - pad, oy - height / 2 - pad, width + pad * 2, height + pad * 2)
}

/** The box around a group's children, in the group's own units (its centre is 0, 0 when the children are centred). */
export function groupBounds(ctx: Ctx2D, children: readonly GroupChild[]): { left: number; top: number; right: number; bottom: number } {
  if (children.length === 0) return { left: 0, top: 0, right: 0, bottom: 0 }
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const c of children) {
    const { width, height } = objectSize(ctx, c)
    // a turned child takes the box around its turned corners
    const a = objectTurn(c)
    const w = Math.abs(width * Math.cos(a)) + Math.abs(height * Math.sin(a))
    const h = Math.abs(width * Math.sin(a)) + Math.abs(height * Math.cos(a))
    left = Math.min(left, c.at.x - w / 2)
    right = Math.max(right, c.at.x + w / 2)
    top = Math.min(top, c.at.y - h / 2)
    bottom = Math.max(bottom, c.at.y + h / 2)
  }
  return { left, top, right, bottom }
}

/** The exact box of what is painted, around the object's centre (its pose), before any turn: no padding (James, 2026-12-02). */
export interface InkBounds {
  left: number
  top: number
  right: number
  bottom: number
}

type Measured = { width?: number; actualBoundingBoxLeft?: number; actualBoundingBoxRight?: number; actualBoundingBoxAscent?: number; actualBoundingBoxDescent?: number }

/**
 * The tight box of an object's paint: a picture or shape its own size; a text the ink of its letters (measured, so the box is
 * never bigger than the words); a group the box around its children's. A context that cannot measure gets the object's size.
 */
export function inkBounds(ctx: Ctx2D, object: MotionObject): InkBounds {
  if (object.kind === 'group') {
    if (object.children.length === 0) return { left: 0, top: 0, right: 0, bottom: 0 }
    const b = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    for (const c of object.children) {
      const k = inkBounds(ctx, c)
      const a = objectTurn(c)
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      for (const [x, y] of [[k.left, k.top], [k.right, k.top], [k.right, k.bottom], [k.left, k.bottom]] as const) {
        const px = c.at.x + x * cos - y * sin
        const py = c.at.y + x * sin + y * cos
        b.left = Math.min(b.left, px)
        b.right = Math.max(b.right, px)
        b.top = Math.min(b.top, py)
        b.bottom = Math.max(b.bottom, py)
      }
    }
    return b
  }
  if (object.kind !== 'text') {
    const { width, height } = objectSize(ctx, object)
    return { left: -width / 2, top: -height / 2, right: width / 2, bottom: height / 2 }
  }
  ctx.save()
  try {
    ctx.font = textFont(object)
    ctx.textBaseline = 'middle'
    const align = object.textAlign ?? 'center'
    ctx.textAlign = align
    const lines = textLines(ctx, object)
    const block = Math.max(...lines.map((l) => widthOf(ctx, l, object.fontSize)))
    const x = align === 'left' ? -block / 2 : align === 'right' ? block / 2 : 0
    const lh = object.fontSize * TEXT_LINE_HEIGHT
    const b = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    lines.forEach((line, k) => {
      const y = lines.length === 1 ? 0 : (k - (lines.length - 1) / 2) * lh
      const m = (ctx.measureText?.(line) ?? {}) as Measured
      const ok = [m.actualBoundingBoxLeft, m.actualBoundingBoxRight, m.actualBoundingBoxAscent, m.actualBoundingBoxDescent].every((v) => typeof v === 'number' && Number.isFinite(v))
      if (ok && line.trim() !== '') {
        b.left = Math.min(b.left, x - (m.actualBoundingBoxLeft as number))
        b.right = Math.max(b.right, x + (m.actualBoundingBoxRight as number))
        b.top = Math.min(b.top, y - (m.actualBoundingBoxAscent as number))
        b.bottom = Math.max(b.bottom, y + (m.actualBoundingBoxDescent as number))
      } else {
        const w = widthOf(ctx, line, object.fontSize)
        const left = align === 'left' ? x : align === 'right' ? x - w : x - w / 2
        b.left = Math.min(b.left, left)
        b.right = Math.max(b.right, left + w)
        b.top = Math.min(b.top, y - object.fontSize / 2)
        b.bottom = Math.max(b.bottom, y + object.fontSize / 2)
      }
    })
    return b
  } finally {
    ctx.restore()
  }
}

/** The path a curved text follows, and whether its letters run against the path's direction to stay readable. */
export interface Along {
  prepared: PreparedPath
  /** True when the path is drawn right to left: the letters are laid the other way round so they are never upside down. */
  reversed: boolean
}

/** The fraction (0-1) along the path of the point nearest to x, y. */
export function nearestFraction(prepared: PreparedPath, x: number, y: number): number {
  const pts = prepared.points
  if (pts.length < 2 || prepared.total <= 0) return 0
  let best = Infinity
  let at = 0
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k]
    const b = pts[k + 1]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len2 = dx * dx + dy * dy
    const u = len2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2)) : 0
    const px = a.x + u * dx - x
    const py = a.y + u * dy - y
    const d = px * px + py * py
    if (d < best) {
      best = d
      at = (prepared.cumulative[k] + u * Math.sqrt(len2)) / prepared.total
    }
  }
  return at
}

/** A point and the direction of the path at a distance along it, carried straight on past either end. */
function alongAt(prepared: PreparedPath, f: number): { x: number; y: number; angle: number } {
  const c = Math.max(0, Math.min(1, f))
  const p = pointAt(prepared, c)
  const angle = angleAt(prepared, c)
  const over = (f - c) * prepared.total
  return { x: p.x + Math.cos(angle) * over, y: p.y + Math.sin(angle) * over, angle }
}

function mixColour(a: string, b: string, t: number): string {
  const hex = (h: string) => {
    const v = h.replace('#', '')
    const full = v.length === 3 ? [...v].map((ch) => ch + ch).join('') : v.slice(0, 6)
    const n = parseInt(full, 16)
    return Number.isNaN(n) ? null : [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const x = hex(a)
  const y = hex(b)
  if (!x || !y) return a
  return `rgb(${x.map((v, k) => Math.round(v + (y[k] - v) * t)).join(',')})`
}

/**
 * Curve along the path (James, 2026-12-04): the words in one line, each letter standing on the path where it falls, turned
 * with the path there. The middle of the words rides where the object is. Appear and Leave (fade, pop, blur, type), Breathe,
 * Bob and the extra turn still work; a gradient runs from the first letter to the last.
 */
function drawCurvedText(ctx: Ctx2D, object: Extract<MotionObject, { kind: 'text' }>, pose: Pose, along: Along, look?: AppearanceState, spot?: SpotState): void {
  const { prepared, reversed } = along
  ctx.font = textFont(object)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  const words = object.text.replace(/\s*\n\s*/g, ' ')
  const chars = [...words]
  if (chars.length === 0) return
  const full = widthOf(ctx, words, object.fontSize)
  const size = (look?.scale ?? 1) * (spot?.scale ?? 1)
  const centre = nearestFraction(prepared, pose.x, pose.y)
  const flip = reversed ? -1 : 1
  const letters = look?.letters ?? 1
  const shown = letters < 1 ? Math.round(Math.max(0, letters) * chars.length) : chars.length
  if (look && look.opacity !== 1) ctx.globalAlpha = look.opacity
  if (look?.blur && look.blur > 0.2 && 'filter' in ctx) ctx.filter = `blur(${look.blur.toFixed(1)}px)`
  const extra = objectTurn(object) + (look?.turn ?? 0) + (spot?.angle ?? 0)
  let before = ''
  for (let k = 0; k < shown; k++) {
    const ch = chars[k]
    const left = widthOf(ctx, before, object.fontSize)
    before += ch
    const right = widthOf(ctx, before, object.fontSize)
    const offset = ((left + right) / 2 - full / 2) * size
    const at = alongAt(prepared, centre + (flip * offset) / prepared.total)
    ctx.save()
    ctx.translate(at.x + (spot?.dx ?? 0), at.y + (spot?.dy ?? 0))
    ctx.rotate(at.angle + (reversed ? Math.PI : 0) + extra)
    if (size !== 1) ctx.scale(size, size)
    const t = chars.length > 1 ? k / (chars.length - 1) : 0
    ctx.fillStyle = typeof object.fill === 'string' ? object.fill : mixColour(object.fill.from, object.fill.to, t)
    ctx.fillText(ch, 0, 0)
    ctx.restore()
  }
}
