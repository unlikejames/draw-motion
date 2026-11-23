import type { Path, Point } from '../engine'
import type { MotionObject, Scene } from '../render/scene'
// The dev page's scene is the starting data (spec editor-ui, requirement 1.5).
// When src/app/dev is deleted (Spec 4), move makeDevScene and the sample picture here.
import { DEV_DEFAULTS, makeDevScene } from '../app/dev/devScene'

export const SAMPLE_PATH_IDS = { second: 'sample-wave', third: 'sample-diagonal' } as const

/** A gentle wave across the upper part of the Reel canvas. */
function wavePoints(): Point[] {
  const count = 40
  return Array.from({ length: count + 1 }, (_, k) => {
    const u = k / count
    return { x: Math.round((140 + 800 * u) * 100) / 100, y: Math.round((520 + 120 * Math.sin(u * 3 * Math.PI)) * 100) / 100 }
  })
}

/** A straight line from the lower left to the upper right. */
function diagonalPoints(): Point[] {
  return [
    { x: 160, y: 1700 },
    { x: 920, y: 1100 },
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
 * The editor's first scene: the dev scene (one S-shaped path with a picture, a star and the word SALE, and one
 * pause point) plus two small sample paths, so the Motion Stack has more than one row.
 */
export function makeSampleScene(): Scene {
  const dev = makeDevScene(DEV_DEFAULTS)
  const extraObjects: MotionObject[] = [
    { id: 'dot', pathId: SAMPLE_PATH_IDS.second, kind: 'shape', shape: 'circle', size: 120, fill: '#6366F1' },
    { id: 'box', pathId: SAMPLE_PATH_IDS.third, kind: 'shape', shape: 'square', size: 120, fill: '#F97316' },
  ]
  return {
    ...dev,
    paths: [...dev.paths, samplePath(SAMPLE_PATH_IDS.second, wavePoints(), 'bounce'), samplePath(SAMPLE_PATH_IDS.third, diagonalPoints(), 'zip')],
    objects: [...dev.objects, ...extraObjects],
  }
}
