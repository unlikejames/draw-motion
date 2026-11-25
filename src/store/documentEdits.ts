import { MAX_SMOOTHNESS } from '../engine'
import type { Feel, MotionSettings, Path } from '../engine'
import type { Scene } from '../render/scene'
import { MAX_HOLD_SECONDS, roundHold, setHold } from './pauseHolds'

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

/** Forward (from the start of the path) or backward (from its end). Forward is the default and is stored as no field. */
export function setDirection(pathId: string, direction: 'forward' | 'backward'): SceneEdit {
  return (scene) =>
    updatePath(scene, pathId, (path) => {
      if ((path.motion.direction ?? 'forward') === direction) return path
      const { direction: _old, ...rest } = path.motion
      void _old
      return { ...path, motion: direction === 'forward' ? rest : { ...rest, direction } }
    })
}

/** The longest path name the Paths list keeps. */
export const MAX_PATH_NAME = 40

/** "Path 3" for the third row, or the name the user gave it. */
export function pathName(path: Pick<Path, 'name'>, index: number): string {
  return path.name?.trim() || `Path ${index + 1}`
}

/**
 * Renames a path (double-click in the Paths list). Spaces at the ends go, at most 40 letters. An empty name, or the default
 * "Path <n>", removes the field so the row is numbered again. Same scene when nothing changes.
 */
export function renamePath(pathId: string, name: string): SceneEdit {
  return (scene) => {
    const index = scene.paths.findIndex((p) => p.id === pathId)
    const clean = name.replace(/\s+/g, ' ').trim().slice(0, MAX_PATH_NAME)
    const keep = clean !== '' && clean !== `Path ${index + 1}`
    return updatePath(scene, pathId, (path) => {
      if (keep ? path.name === clean : path.name === undefined) return path
      if (keep) return { ...path, name: clean }
      const { name: _old, ...rest } = path
      void _old
      return rest
    })
  }
}

/** Shows or hides one path's line and pause markers on the canvas. Absent means shown; showing it again removes the field. */
export function setShowLine(pathId: string, show: boolean): SceneEdit {
  return (scene) =>
    updatePath(scene, pathId, (path) => {
      if ((path.showLine !== false) === show) return path
      if (show) {
        const { showLine: _gone, ...rest } = path
        void _gone
        return rest
      }
      return { ...path, showLine: false }
    })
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

/**
 * Sets a pause point's own seconds: the time for every object without its own (the "Pause here" stepper). Objects with
 * their own time keep it, unless it now equals the new time (then the override is dropped). 0-600, hundredths.
 */
export function setPauseDefault(pathId: string, index: number, seconds: number): SceneEdit {
  return (scene) =>
    updatePath(scene, pathId, (path) => {
      const pause = path.pauses[index]
      if (!pause || !Number.isFinite(seconds)) return path
      const value = roundHold(seconds)
      if (value === pause.seconds) return path
      const overrides: NonNullable<typeof pause.overrides> = {}
      for (const [id, o] of Object.entries(pause.overrides ?? {})) {
        // "stops" with no seconds of its own follows the pause point's time, so it is not needed any more
        if (o.stops && o.seconds === undefined) continue
        const own = o.stops ? (o.seconds ?? 0) : 0
        if (own !== value) overrides[id] = o
      }
      const { overrides: _old, ...bare } = pause
      void _old
      const next = Object.keys(overrides).length > 0 ? { ...bare, seconds: value, overrides } : { ...bare, seconds: value }
      return { ...path, pauses: path.pauses.map((p, k) => (k === index ? next : p)) }
    })
}

/** "Use the same time for all": every object holds for the pause point's own seconds again (all overrides go). */
export function samePauseForAll(pathId: string, index: number): SceneEdit {
  return (scene) =>
    updatePath(scene, pathId, (path) => {
      const pause = path.pauses[index]
      if (!pause?.overrides) return path
      const { overrides: _old, ...bare } = pause
      void _old
      return { ...path, pauses: path.pauses.map((p, k) => (k === index ? bare : p)) }
    })
}

/**
 * Swaps the picture of an image object. The object keeps its place in the train (same id, same path, same order) and all
 * its settings (size). `name` (the new file's cleaned-up name) renames it. Same scene when the object is not a picture, is
 * unknown, or already has that picture and name.
 */
export function replaceObjectImage(objectId: string, imageId: string, name?: string): SceneEdit {
  return (scene) => {
    const index = scene.objects.findIndex((o) => o.id === objectId)
    const old = scene.objects[index]
    if (!old || old.kind !== 'image' || (old.imageId === imageId && (name === undefined || old.name === name))) return scene
    const next = name === undefined ? { ...old, imageId } : { ...old, imageId, name }
    return { ...scene, objects: scene.objects.map((o, k) => (k === index ? next : o)) }
  }
}

/** Removes one pause point (by its place in the path's list). */
export function removePause(pathId: string, index: number): SceneEdit {
  return (scene) =>
    updatePath(scene, pathId, (path) =>
      index < 0 || index >= path.pauses.length ? path : { ...path, pauses: path.pauses.filter((_, k) => k !== index) },
    )
}

/** Where a new pause at `at` lands in a path's (sorted) list of pauses. */
export function pauseIndexFor(pauses: readonly { at: number }[], at: number): number {
  const k = pauses.findIndex((p) => p.at > at)
  return k < 0 ? pauses.length : k
}

/**
 * Adds a pause point at fraction `at` (0-1) of the path, `seconds` long for every object, kept in order along the path.
 * A pause already at the same place (within 0.1% of the path) is not doubled.
 */
export function addPause(pathId: string, at: number, seconds = 1): SceneEdit {
  return (scene) =>
    updatePath(scene, pathId, (path) => {
      if (!Number.isFinite(at)) return path
      const f = clamp(at, 0, 1)
      if (path.pauses.some((p) => Math.abs(p.at - f) < 0.001)) return path
      const pauses = [...path.pauses]
      pauses.splice(pauseIndexFor(pauses, f), 0, { at: f, seconds: clamp(seconds, 0, MAX_HOLD_SECONDS) })
      return { ...path, pauses }
    })
}

/**
 * Moves one path to a new place in the list, which is its layer order: the first path is the top row of the Motion Stack
 * and is drawn on top. `toIndex` is the place it should have afterwards (clamped to the list). Same scene when nothing moves.
 */
export function movePath(pathId: string, toIndex: number): SceneEdit {
  return (scene) => {
    const from = scene.paths.findIndex((p) => p.id === pathId)
    if (from < 0 || !Number.isFinite(toIndex)) return scene
    const to = Math.min(scene.paths.length - 1, Math.max(0, Math.round(toIndex)))
    if (to === from) return scene
    const paths = [...scene.paths]
    const [moved] = paths.splice(from, 1)
    if (!moved) return scene
    paths.splice(to, 0, moved)
    return { ...scene, paths }
  }
}

/**
 * Where a row ends up when it is dropped into a gap. Gap `g` is the space before row `g` (0 to n, n = after the last row).
 * Dropping below its own place moves everything up by one, so the target is one less.
 */
export function targetIndexForGap(from: number, gap: number): number {
  return gap > from ? gap - 1 : gap
}

/** The gap under a pointer: before the first row whose middle is below the pointer, or the last gap. */
export function gapForPointer(pointerY: number, rows: readonly { top: number; height: number }[]): number {
  const found = rows.findIndex((r) => pointerY < r.top + r.height / 2)
  return found < 0 ? rows.length : found
}
