import type { AppearanceState, Pose, SpotState } from '../engine'
import type { ImageStore } from './imageStore'
import type { GroupChild, MotionObject } from './scene'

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

function drawBody(ctx: Ctx2D, object: MotionObject, images: ImageStore, childSpot?: ChildSpot): void {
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
      ctx.fillStyle = object.fill
      const w = object.size
      const h = object.height ?? object.size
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
      ctx.fillStyle = object.fill
      ctx.font = textFont(object)
      ctx.textBaseline = 'middle'
      const lines = textLines(ctx, object)
      const align = object.textAlign ?? 'center'
      ctx.textAlign = align
      const block = Math.max(...lines.map((l) => widthOf(ctx, l, object.fontSize)))
      const x = align === 'left' ? -block / 2 : align === 'right' ? block / 2 : 0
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
export function drawObject(ctx: Ctx2D, object: MotionObject, pose: Pose, images: ImageStore, facing = true, look?: AppearanceState, spot?: SpotState, childSpot?: ChildSpot): void {
  ctx.save()
  try {
    // on the spot: a nudge on screen (Bob), then an extra turn (Spin, Sway) and size (Breathe) around its own centre
    ctx.translate(pose.x + (spot?.dx ?? 0), pose.y + (spot?.dy ?? 0))
    const turn = (facing ? pose.angle : 0) + objectTurn(object) + (spot?.angle ?? 0)
    ctx.rotate(turn)
    if (spot && spot.scale !== 1) ctx.scale(spot.scale, spot.scale)
    if (look) {
      if (look.opacity !== 1) ctx.globalAlpha = look.opacity
      if (look.scale !== 1) ctx.scale(look.scale, look.scale)
      if (look.wipe.left < 1 || look.wipe.up < 1) {
        // a wipe shows part of the object's own box: from its left edge, or from its bottom edge upwards
        const { width, height } = objectSize(ctx, object)
        ctx.beginPath()
        ctx.rect(-width / 2 - 2, height / 2 - (height + 4) * look.wipe.up, (width + 4) * look.wipe.left, (height + 4) * look.wipe.up)
        ctx.clip()
      }
    }
    drawBody(ctx, object, images, childSpot)
  } catch {
    // A bad object must not stop the rest of the frame.
  } finally {
    ctx.restore()
  }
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
