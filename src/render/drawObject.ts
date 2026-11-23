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
      if (object.shape === 'circle') {
        ctx.beginPath()
        ctx.arc(0, 0, object.size / 2, 0, Math.PI * 2)
        ctx.fill()
      } else if (object.shape === 'square') {
        ctx.fillRect(-object.size / 2, -object.size / 2, object.size, object.size)
      } else {
        starPath(ctx, object.size)
        ctx.fill()
      }
      return
    }
    case 'text': {
      ctx.fillStyle = object.fill
      ctx.font = `${object.fontWeight} ${object.fontSize}px Inter, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(object.text, 0, 0)
      return
    }
  }
}

/** Draws one object, centred on its pose and turned by its angle. Never throws. */
export function drawObject(ctx: Ctx2D, object: MotionObject, pose: Pose, images: ImageStore): void {
  ctx.save()
  try {
    ctx.translate(pose.x, pose.y)
    ctx.rotate(pose.angle)
    drawBody(ctx, object, images)
  } catch {
    // A bad object must not stop the rest of the frame.
  } finally {
    ctx.restore()
  }
}
