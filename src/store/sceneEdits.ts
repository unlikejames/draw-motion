import type { Fill, LinearGradientFill } from '../render/fill'
import type { Scene } from '../render/scene'
import type { SceneEdit } from './documentEdits'

export const MIN_SCENE_SECONDS = 3
export const MAX_SCENE_SECONDS = 10
export const SCENE_SECONDS_STEP = 0.5
/** The second colour of a gradient made from a plain colour. */
export const NEW_GRADIENT_TO = '#6B3FD8'

/** The scene's length in seconds, kept in 3-10 and on a half second. */
export function clampSeconds(v: number): number {
  const n = Number.isFinite(v) ? v : 6
  return Math.min(MAX_SCENE_SECONDS, Math.max(MIN_SCENE_SECONDS, Math.round(n / SCENE_SECONDS_STEP) * SCENE_SECONDS_STEP))
}

export function setDuration(seconds: number): SceneEdit {
  return (scene) => {
    const duration = clampSeconds(seconds)
    return scene.duration === duration ? scene : { ...scene, duration }
  }
}

/** True when every path loops (a scene with no paths does not). */
export function sceneLoops(scene: Scene): boolean {
  return scene.paths.length > 0 && scene.paths.every((p) => p.motion.loop)
}

/** Loop on or off for every path of the scene. */
export function setSceneLoop(on: boolean): SceneEdit {
  return (scene) =>
    scene.paths.every((p) => p.motion.loop === on) ? scene : { ...scene, paths: scene.paths.map((p) => (p.motion.loop === on ? p : { ...p, motion: { ...p.motion, loop: on } })) }
}

/** The first colour of any background. */
export const firstColour = (fill: Fill): string => (typeof fill === 'string' ? fill : fill.from)

/** Colour to gradient keeps the colour as its start; gradient to colour keeps the start. Same kind: no change. */
export function setBackgroundKind(kind: 'colour' | 'gradient'): SceneEdit {
  return (scene) => {
    const isGradient = typeof scene.background !== 'string'
    if (kind === 'gradient' && !isGradient) {
      const g: LinearGradientFill = { kind: 'linear', angle: 180, from: scene.background as string, to: NEW_GRADIENT_TO }
      return { ...scene, background: g }
    }
    if (kind === 'colour' && isGradient) return { ...scene, background: firstColour(scene.background) }
    return scene
  }
}

/** One colour of the background: the plain colour, or the start or the end of the gradient. */
export function setBackgroundColour(which: 'from' | 'to', colour: string): SceneEdit {
  return (scene) => {
    const bg = scene.background
    if (typeof bg === 'string') return which === 'from' && bg !== colour ? { ...scene, background: colour } : scene
    return bg[which] === colour ? scene : { ...scene, background: { ...bg, [which]: colour } }
  }
}

/** The gradient's angle, kept to 0-345 in steps of 15. A plain colour is left alone. */
export function setGradientAngle(angle: number): SceneEdit {
  return (scene) => {
    const bg = scene.background
    if (typeof bg === 'string') return scene
    const a = Math.min(345, Math.max(0, Math.round((Number.isFinite(angle) ? angle : 0) / 15) * 15))
    return bg.angle === a ? scene : { ...scene, background: { ...bg, angle: a } }
  }
}
