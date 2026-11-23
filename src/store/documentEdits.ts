import { MAX_SMOOTHNESS } from '../engine'
import type { Feel, MotionSettings, Path } from '../engine'
import type { Scene } from '../render/scene'
import { setHold } from './pauseHolds'

/** A change to the document: a pure function. It returns the same scene when nothing changes. */
export type SceneEdit = (scene: Scene) => Scene

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value))
}

/** Replaces one path. Unknown id, or a result that is the same object: the scene is returned as it was. */
export function updatePath(scene: Scene, pathId: string, change: (path: Path) => Path): Scene {
  const index = scene.paths.findIndex((p) => p.id === pathId)
  const old = scene.paths[index]
  if (index < 0 || !old) return scene
  const next = change(old)
  if (next === old) return scene
  return { ...scene, paths: scene.paths.map((p, k) => (k === index ? next : p)) }
}

function setMotion<K extends keyof MotionSettings>(pathId: string, key: K, value: MotionSettings[K]): SceneEdit {
  return (scene) =>
    updatePath(scene, pathId, (path) => (path.motion[key] === value ? path : { ...path, motion: { ...path.motion, [key]: value } }))
}

/** 0-100. A value that is not a number changes nothing. */
export function setSpeed(pathId: string, speed: number): SceneEdit {
  return Number.isFinite(speed) ? setMotion(pathId, 'speed', clamp(speed, 0, 100)) : (scene) => scene
}

/** 0-100. A value that is not a number changes nothing. */
export function setSpacing(pathId: string, spacing: number): SceneEdit {
  return Number.isFinite(spacing) ? setMotion(pathId, 'spacing', clamp(spacing, 0, 100)) : (scene) => scene
}

/** 0 up to the engine's maximum. A value that is not a number changes nothing. */
export function setSmoothness(pathId: string, smoothness: number): SceneEdit {
  return Number.isFinite(smoothness) ? setMotion(pathId, 'smoothness', clamp(smoothness, 0, MAX_SMOOTHNESS)) : (scene) => scene
}

export function setLoop(pathId: string, loop: boolean): SceneEdit {
  return setMotion(pathId, 'loop', loop)
}

export function setReverse(pathId: string, reverse: boolean): SceneEdit {
  return setMotion(pathId, 'reverse', reverse)
}

export function setFeel(pathId: string, feel: Feel): SceneEdit {
  return (scene) => updatePath(scene, pathId, (path) => (path.feel === feel ? path : { ...path, feel }))
}

/** Sets one object's hold at one pause point, in seconds. 0 makes the object pass through. */
export function setPauseSeconds(pathId: string, index: number, objectId: string, seconds: number): SceneEdit {
  return (scene) =>
    updatePath(scene, pathId, (path) => {
      const pause = path.pauses[index]
      if (!pause) return path
      const next = setHold(pause, objectId, seconds)
      return next === pause ? path : { ...path, pauses: path.pauses.map((p, k) => (k === index ? next : p)) }
    })
}

/** Removes one pause point (by its place in the path's list). */
export function removePause(pathId: string, index: number): SceneEdit {
  return (scene) =>
    updatePath(scene, pathId, (path) =>
      index < 0 || index >= path.pauses.length ? path : { ...path, pauses: path.pauses.filter((_, k) => k !== index) },
    )
}
