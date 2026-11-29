import { cycleLengthMs } from '../engine'
import { objectsOnPath } from '../render/scene'
import type { Scene } from '../render/scene'
import type { ExportOptions, ExportPlan } from './types'

/** Nearest even whole number, at least 2. H.264 needs even width and height. */
export function toEven(n: number): number {
  const v = Number.isFinite(n) ? n : 2
  return Math.max(2, 2 * Math.round(v / 2))
}

/** A whole number of loops, at least 1. */
export function wholeLoops(loops: number): number {
  return Number.isFinite(loops) ? Math.max(1, Math.floor(loops)) : 1
}

/**
 * One lap of the whole scene: the longest cycle of any object, since each object has its own pauses.
 * A path with no objects counts once, with the default pauses.
 */
export function sceneLapMs(scene: Scene): number {
  // a scene with its own duration (the AI's) is exactly that long
  if (scene.duration !== undefined && scene.duration > 0) return scene.duration * 1000
  let longest = 0
  for (const path of scene.paths) {
    const objects = objectsOnPath(scene, path.id)
    if (objects.length === 0) longest = Math.max(longest, cycleLengthMs(path))
    for (const object of objects) longest = Math.max(longest, cycleLengthMs(path, object.id))
  }
  return longest
}

/** Time of frame `n` in ms. Frames are evenly spaced by 1000 / fps. */
export function frameTimeMs(fps: number, n: number): number {
  return (n * 1000) / fps
}

/** Works out size, length and frame count. Same inputs always give the same plan. */
export function planExport(scene: Scene, options: ExportOptions): ExportPlan {
  const loops = wholeLoops(options.loops)
  const lapMs = sceneLapMs(scene)
  const durationMs = lapMs * loops
  return {
    width: toEven(scene.width),
    height: toEven(scene.height),
    fps: options.fps,
    loops,
    lapMs,
    durationMs,
    frameCount: Math.max(1, Math.round((durationMs * options.fps) / 1000)),
  }
}
