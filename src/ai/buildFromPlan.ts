/**
 * A repaired motion plan as a scene (docs/design/ai-motion-brain.md), built only from parts the editor has too: preset-like
 * curves with their anchors, feels, pauses, pictures, shapes and texts with their look. Pure: no store, no DOM. Everything
 * stays editable, and the preview and the export draw it with the same function.
 */
import type { Anchor, Path, PausePoint, Point } from '../engine'
import { fitCurve } from '../editor/draw/fitCurve'
import { CIRCLE_K } from '../editor/draw/shapes'
import { pathFromCurve } from '../editor/draw/newPath'
import type { Fill } from '../render/fill'
import type { MotionObject, Scene } from '../render/scene'
import { FORMAT_SIZES } from '../render/scene'
import type { Plan, PlanBox, PlanObject, PlanPath, PlanShape } from './plan'

/** The product photo, already in the browser's picture library. */
export interface PlanPhoto {
  imageId: string
  width: number
  height: number
  fileName: string
}

export interface PlanBuildOptions {
  /** The frame in pixels. Default: the Reel's. */
  size?: { width: number; height: number }
  photo?: PlanPhoto
}

const corner = (p: Point): Anchor => ({ p, smooth: false })

interface Curve {
  anchors: Anchor[]
  closed: boolean
}

/**
 * The curve for a plan shape inside `box` (pixels). Each one starts where the objects should start: a line, arc, wave,
 * zigzag and S-curve run from the left to the right; a circle starts at the top and goes clockwise; a spiral starts at its
 * outer end; a point does not move at all.
 */
export function planCurve(shape: PlanShape, box: PlanBox, frame: { width: number; height: number }): Curve {
  const x = box.x * frame.width
  const y = box.y * frame.height
  const w = box.w * frame.width
  const h = box.h * frame.height
  const cx = x + w / 2
  const cy = y + h / 2
  switch (shape) {
    case 'point':
      return { anchors: [corner({ x: cx, y: cy }), corner({ x: cx, y: cy })], closed: false }
    case 'line':
      return { anchors: [corner({ x, y: y + h }), corner({ x: x + w, y })], closed: false }
    case 'arc':
      return {
        anchors: [
          { p: { x, y: y + h }, out: { x: w / 6, y: -h * (4 / 3) }, smooth: false },
          { p: { x: x + w, y: y + h }, in: { x: -w / 6, y: -h * (4 / 3) }, smooth: false },
        ],
        closed: false,
      }
    case 's-curve':
      return {
        anchors: [
          { p: { x, y: y + h }, out: { x: w / 2, y: 0 }, smooth: false },
          { p: { x: x + w, y }, in: { x: -w / 2, y: 0 }, smooth: false },
        ],
        closed: false,
      }
    case 'zigzag': {
      const n = 5
      return { anchors: Array.from({ length: n }, (_, k) => corner({ x: x + (w * k) / (n - 1), y: k % 2 === 0 ? y + h : y })), closed: false }
    }
    case 'wave': {
      const samples: Point[] = []
      for (let k = 0; k <= 60; k++) {
        const u = k / 60
        samples.push({ x: x + w * u, y: cy - (h / 2) * Math.sin(u * Math.PI * 4) })
      }
      return { anchors: fitCurve(samples, Math.max(0.25, Math.max(w, h) / 800)), closed: false }
    }
    case 'circle': {
      const rx = w / 2
      const ry = h / 2
      const kx = CIRCLE_K * rx
      const ky = CIRCLE_K * ry
      return {
        anchors: [
          { p: { x: cx, y: cy - ry }, in: { x: -kx, y: 0 }, out: { x: kx, y: 0 }, smooth: true },
          { p: { x: cx + rx, y: cy }, in: { x: 0, y: -ky }, out: { x: 0, y: ky }, smooth: true },
          { p: { x: cx, y: cy + ry }, in: { x: kx, y: 0 }, out: { x: -kx, y: 0 }, smooth: true },
          { p: { x: cx - rx, y: cy }, in: { x: 0, y: ky }, out: { x: 0, y: -ky }, smooth: true },
        ],
        closed: true,
      }
    }
    case 'spiral': {
      const turns = 2.5
      const total = turns * 2 * Math.PI
      const samples: Point[] = []
      for (let deg = 0; deg <= turns * 360; deg += 5) {
        const theta = (deg * Math.PI) / 180
        const k = 1 - 0.9 * (theta / total)
        const a = -Math.PI / 2 + theta
        samples.push({ x: cx + Math.cos(a) * (w / 2) * k, y: cy + Math.sin(a) * (h / 2) * k })
      }
      return { anchors: fitCurve(samples, Math.max(0.25, Math.max(w, h) / 800)), closed: false }
    }
  }
}

/** The smoothing every plan path gets: a little, so a turn never snaps. */
export const PLAN_SMOOTHNESS = 0.3

function buildPath(p: PlanPath, frame: { width: number; height: number }): Path {
  const curve = planCurve(p.shape, p.box, frame)
  const base = pathFromCurve(p.id, curve.anchors, curve.closed)
  const pauses: PausePoint[] = p.pauses.map((q) => ({ at: q.at, seconds: q.seconds }))
  return {
    ...base,
    feel: p.feel,
    pauses,
    motion: { speed: p.speed, spacing: 0, loop: p.loop, reverse: p.backAndForth, faceDirection: p.turnWithPath, smoothness: PLAN_SMOOTHNESS },
  }
}

function buildBackground(plan: Plan): Fill {
  const [from = '#FFFFFF', to] = plan.background.colors
  return plan.background.type === 'gradient' && to ? { kind: 'linear', angle: plan.background.angle, from, to } : from
}

function buildObject(o: PlanObject, id: string, frame: { width: number; height: number }, photo: PlanPhoto | undefined): MotionObject | null {
  const look = {
    startAt: o.startAt,
    endAt: o.endAt,
    enter: o.enter,
    enterDuration: o.enterDuration,
    exit: o.exit,
    exitDuration: o.exitDuration,
    scaleFrom: o.scaleFrom,
    scaleTo: o.scaleTo,
    opacityFrom: o.opacityFrom,
    opacityTo: o.opacityTo,
  }
  const width = ((o.size ?? 20) / 100) * frame.width
  if (o.kind === 'text') {
    const style = o.style
    if (!o.text || !style) return null
    return {
      id,
      pathId: o.pathId,
      kind: 'text',
      text: o.text,
      name: o.text,
      fontSize: Math.min(400, Math.round((style.size / 100) * frame.height)),
      fontWeight: style.weight,
      fill: style.color,
      maxWidth: Math.round((style.maxWidth / 100) * frame.width),
      look,
    }
  }
  if (o.kind === 'photo') {
    if (!photo) return null
    const aspect = photo.width > 0 && photo.height > 0 ? photo.height / photo.width : 1
    // a tall photo (a phone) is made smaller so it is never taller than 70% of the frame, whatever width the plan asked for
    const fit = Math.min(1, (0.7 * frame.height) / (width * aspect))
    return { id, pathId: o.pathId, kind: 'image', imageId: photo.imageId, width: width * fit, height: width * aspect * fit, name: photo.fileName, look }
  }
  const fill = o.color ?? '#6366F1'
  switch (o.shape ?? 'circle') {
    case 'star':
      return { id, pathId: o.pathId, kind: 'shape', shape: 'star', size: width, fill, name: 'Star', look }
    case 'burst':
      return { id, pathId: o.pathId, kind: 'shape', shape: 'burst', size: width, fill, name: 'Burst', look }
    case 'rect':
      return { id, pathId: o.pathId, kind: 'shape', shape: 'square', size: width, fill, name: 'Rectangle', look }
    case 'pill':
      return { id, pathId: o.pathId, kind: 'shape', shape: 'pill', size: width, height: width * 0.4, fill, name: 'Pill', look }
    default:
      return { id, pathId: o.pathId, kind: 'shape', shape: 'circle', size: width, fill, name: 'Circle', look }
  }
}

/** The scene for a repaired plan. A photo object without a photo is left out. */
export function buildFromPlan(plan: Plan, opts: PlanBuildOptions = {}): Scene {
  const frame = opts.size ?? FORMAT_SIZES.reel
  const paths = plan.paths.map((p) => buildPath(p, frame))
  const objects: MotionObject[] = []
  plan.objects.forEach((o, k) => {
    const built = buildObject(o, `obj-${k + 1}`, frame, opts.photo)
    if (built) objects.push(built)
  })
  return { width: frame.width, height: frame.height, duration: plan.duration, background: buildBackground(plan), paths, objects }
}
