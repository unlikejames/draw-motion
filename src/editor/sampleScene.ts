import type { Path, Point } from '../engine'
import type { MotionObject, Scene } from '../render/scene'
import { FORMAT_SIZES } from '../render/scene'
// The dev page's scene is the starting data (spec editor-ui, requirement 1.5): its picture, star, word SALE and pause point.
// When src/app/dev is deleted (Spec 4), move DEV_DEFAULTS, the sample picture and the object list here.
import { DEV_DEFAULTS, DEV_PATH_ID, makeDevScene } from '../app/dev/devScene'

export const SAMPLE_PATH_IDS = { second: 'sample-wave', third: 'sample-diagonal' } as const

/**
 * A smooth line through the key points (Catmull-Rom), flattened to points.
 * The editor's scene is Wide (1920 x 1080) so the preview has the proportions of Figma frame 02 (658 x 370).
 */
export function smoothThrough(keys: readonly Point[], perSegment = 24): Point[] {
  const at = (i: number): Point => keys[Math.min(keys.length - 1, Math.max(0, i))] as Point
  const out: Point[] = []
  for (let i = 0; i < keys.length - 1; i++) {
    const p0 = at(i - 1)
    const p1 = at(i)
    const p2 = at(i + 1)
    const p3 = at(i + 2)
    for (let k = 0; k < perSegment; k++) {
      const t = k / perSegment
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push({ x: Math.round(f(p0.x, p1.x, p2.x, p3.x) * 100) / 100, y: Math.round(f(p0.y, p1.y, p2.y, p3.y) * 100) / 100 })
    }
  }
  const last = keys[keys.length - 1]
  if (last) out.push({ ...last })
  return out
}

/** The path of Figma frame 02, scaled from 658 x 370 up to 1920 x 1080: up over a bump, down into a dip, then up to the right. */
function mainPoints(): Point[] {
  return smoothThrough([
    { x: 117, y: 875 },
    { x: 277, y: 656 },
    { x: 500, y: 700 },
    { x: 715, y: 782 },
    { x: 1000, y: 600 },
    { x: 1371, y: 277 },
    { x: 1809, y: 379 },
  ])
}

function wavePoints(): Point[] {
  return smoothThrough([
    { x: 160, y: 300 },
    { x: 500, y: 180 },
    { x: 860, y: 340 },
    { x: 1200, y: 190 },
    { x: 1560, y: 300 },
  ])
}

function diagonalPoints(): Point[] {
  return [
    { x: 260, y: 980 },
    { x: 1500, y: 860 },
  ]
}

function samplePath(id: string, points: Point[], feel: Path['feel']): Path {
  return {
    id,
    points,
    pauses: [],
    feel,
    motion: { speed: 55, spacing: 0, loop: true, reverse: false, faceDirection: false, smoothness: 0.2 },
  }
}

/**
 * The editor's first scene: the dev scene's objects and pause point on a Wide white canvas, with the first path
 * drawn like Figma frame 02, plus two small sample paths so the Motion Stack has more than one row.
 */
export function makeSampleScene(): Scene {
  const dev = makeDevScene(DEV_DEFAULTS)
  const main = dev.paths.find((p) => p.id === DEV_PATH_ID)
  if (!main) throw new Error('the dev scene has no main path')
  const sizes: Record<string, number> = { photo: 300, star: 220, label: 150 }
  const devObjects: MotionObject[] = dev.objects.map((o) => {
    const size = sizes[o.id]
    if (size === undefined) return o
    if (o.kind === 'image') return { ...o, width: size, height: size }
    if (o.kind === 'shape') return { ...o, size }
    return { ...o, fontSize: size }
  })
  const extraObjects: MotionObject[] = [
    { id: 'dot', pathId: SAMPLE_PATH_IDS.second, kind: 'shape', shape: 'circle', size: 150, fill: '#6366F1' },
    { id: 'box', pathId: SAMPLE_PATH_IDS.third, kind: 'shape', shape: 'square', size: 150, fill: '#F97316' },
  ]
  return {
    ...FORMAT_SIZES.wide,
    background: '#FFFFFF',
    paths: [{ ...main, points: mainPoints() }, samplePath(SAMPLE_PATH_IDS.second, wavePoints(), 'bounce'), samplePath(SAMPLE_PATH_IDS.third, diagonalPoints(), 'zip')],
    objects: [...devObjects, ...extraObjects],
  }
}
