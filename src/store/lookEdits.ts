import type { Appearance, Reveal } from '../engine'
import { DEFAULT_REVEAL_SECONDS } from '../engine'
import { sceneLapMs } from '../export/plan'
import type { Scene } from '../render/scene'
import type { SceneEdit } from './documentEdits'
import { updateObject } from './objectEdits'

/** The three "Takes" choices of the Appear and Leave rows (docs/design/manual-controls.md). */
export const TAKES: readonly { label: string; seconds: number }[] = [
  { label: 'Quick', seconds: 0.2 },
  { label: 'Smooth', seconds: 0.4 },
  { label: 'Slow', seconds: 0.8 },
]
/** The shortest time on screen, in seconds. */
export const MIN_ON_SCREEN = 0.3
/** Times snap to this many seconds. */
export const TIME_STEP = 0.1

const round1 = (v: number) => Math.round(v * 10) / 10
// a scene length is not always on the 0.1 s grid (the AI may pick 3.75 s), so a limit goes down or up to the grid, never past the minimum
const floor1 = (v: number) => Math.floor(v * 10 + 1e-9) / 10
const ceil1 = (v: number) => Math.ceil(v * 10 - 1e-9) / 10

/** The choice nearest to the stored seconds (0.35 shows as Smooth). The stored value only changes when the person taps. */
export function nearestTakes(seconds: number | undefined): number {
  const v = typeof seconds === 'number' && Number.isFinite(seconds) ? seconds : DEFAULT_REVEAL_SECONDS
  let best = TAKES[1]!
  for (const t of TAKES) if (Math.abs(t.seconds - v) < Math.abs(best.seconds - v)) best = t
  return best.seconds
}

/** The scene's length in seconds: its own, or the longest cycle. */
export function sceneSeconds(scene: Scene): number {
  const s = sceneLapMs(scene) / 1000
  return s > 0 && Number.isFinite(s) ? s : 1
}

/** When the object is on screen, in seconds, inside the scene. */
export function onScreenRange(look: Appearance | undefined, length: number): { start: number; end: number } {
  const start = Math.min(Math.max(look?.startAt ?? 0, 0), length)
  const end = Math.min(Math.max(look?.endAt ?? length, start), length)
  return { start, end }
}

/**
 * A new range for the bar: both ends snap to 0.1 s, stay inside the scene, and are at least 0.3 s apart. `moved` says which
 * end the person is dragging so the other one holds still ('both' moves the whole bar and keeps its length).
 */
export function dragRange(range: { start: number; end: number }, length: number, moved: 'start' | 'end' | 'both', to: number): { start: number; end: number } {
  const len = Math.max(length, MIN_ON_SCREEN)
  if (moved === 'both') {
    const width = range.end - range.start
    const start = Math.min(Math.max(round1(to), 0), Math.max(0, round1(len - width)))
    return { start, end: Math.min(len, round1(start + width)) }
  }
  if (moved === 'start') {
    const start = Math.min(Math.max(round1(to), 0), floor1(range.end - MIN_ON_SCREEN))
    return { start: Math.max(0, start), end: range.end }
  }
  const end = Math.max(Math.min(round1(to), len), ceil1(range.start + MIN_ON_SCREEN))
  return { start: range.start, end: Math.min(end, len) }
}

/** The look with these changes on top. An empty look is left out of the object. */
export function updateLook(objectId: string, patch: Appearance): SceneEdit {
  return (scene) => {
    const old = scene.objects.find((o) => o.id === objectId)
    if (!old) return scene
    const look: Appearance = { ...old.look, ...patch }
    for (const k of Object.keys(look) as (keyof Appearance)[]) if (look[k] === undefined) delete look[k]
    return updateObject(objectId, { look: Object.keys(look).length === 0 ? undefined : look })(scene)
  }
}

/** The choices of In and Out (Blur, Type and Stamp, James 2 Dec). */
export const REVEAL_CHOICES = ['none', 'fade', 'pop', 'blur', 'type', 'stamp', 'wipe'] as const
export type RevealChoice = (typeof REVEAL_CHOICES)[number]

/** Which choice a stored reveal shows as. */
export function choiceOf(reveal: Reveal | undefined): RevealChoice {
  if (reveal === 'wipe-left' || reveal === 'wipe-up') return 'wipe'
  return reveal ?? 'none'
}

/** The reveal to store for a choice: Wipe keeps the direction the AI chose, else left. */
export function revealFor(choice: RevealChoice, current: Reveal | undefined): Reveal {
  if (choice !== 'wipe') return choice
  return current === 'wipe-up' ? 'wipe-up' : 'wipe-left'
}

/** A stepper's next value: `step` steps up or down, kept in range and rounded to 4 places (no 0.1+0.2 noise). */
export function stepValue(value: number, direction: 1 | -1, step: number, min: number, max: number): number {
  const next = Math.round((value + direction * step) * 10000) / 10000
  return Math.min(max, Math.max(min, next))
}
