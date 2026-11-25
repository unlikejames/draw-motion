import type { Pose } from '../engine'
import type { ImageStore } from './imageStore'
import type { MotionObject } from './scene'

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

function drawBody(ctx: Ctx2D, object: MotionObject, images: ImageStore): void {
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
    case 'text': {
      ctx.fillStyle = object.fill
      ctx.font = textFont(object)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(object.text, 0, 0)
      return
    }
  }
}

/**
 * The canvas font for a text: its family first, then Inter (bundled), so a font that has not loaded (or cannot load, offline)
 * is drawn in Inter (R5.10). Quotes and backslashes are dropped from the name so it stays one safe CSS string.
 */
export function textFont(object: { fontWeight: number; fontSize: number; fontFamily?: string }): string {
  const family = (object.fontFamily ?? '').replace(/["\\]/g, '').trim()
  const stack = family && family !== 'Inter' ? `"${family}", Inter, sans-serif` : 'Inter, sans-serif'
  return `${object.fontWeight} ${object.fontSize}px ${stack}`
}

/** The object's own extra turn, in radians (0 when it has none or a bad number). */
export function objectTurn(object: MotionObject): number {
  const deg = object.rotation ?? 0
  return Number.isFinite(deg) ? (deg * Math.PI) / 180 : 0
}

/**
 * Draws one object, centred on its pose. It turns along the path when it faces its direction (its own setting, or the
 * path's when it has none: `facing`), plus its own Rotate. Never throws.
 */
export function drawObject(ctx: Ctx2D, object: MotionObject, pose: Pose, images: ImageStore, facing = true): void {
  ctx.save()
  try {
    ctx.translate(pose.x, pose.y)
    const turn = (facing ? pose.angle : 0) + objectTurn(object)
    ctx.rotate(turn)
    drawBody(ctx, object, images)
  } catch {
    // A bad object must not stop the rest of the frame.
  } finally {
    ctx.restore()
  }
}
