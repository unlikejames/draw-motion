/**
 * The versions of the result stage (Figma 06 and 07): the scene it opened with is version 1; every answer from the AI adds
 * the next one. A pure reducer, so Cancel, Stop and "Use this" are easy to test. Nothing here knows about React or the AI.
 */
import type { Plan } from './plan'
import type { Scene } from '../render/scene'

export interface Version {
  /** 1, 2, 3 … in the order they were made; never reused. */
  n: number
  scene: Scene
  /** The plan it was built from (absent for the scene the stage opened with when it did not come from a plan). */
  plan?: Plan
  /** What the seller asked for to get it (absent for version 1). */
  asked?: string
}

export interface Stage {
  versions: readonly Version[]
  /** The version that plays big in the middle. */
  shown: number
  /** The version being made: its number and the words that asked for it. Null when nothing is being made. */
  making: { n: number; asked: string } | null
}

/** The stage when it opens: one version, shown. */
export function openStage(scene: Scene, plan?: Plan): Stage {
  return { versions: [{ n: 1, scene, ...(plan ? { plan } : {}) }], shown: 1, making: null }
}

export type StageAction =
  | { kind: 'ask'; asked: string }
  | { kind: 'arrive'; scene: Scene; plan?: Plan }
  | { kind: 'cancel' }
  | { kind: 'show'; n: number }

/** The number the next version gets. */
export const nextNumber = (s: Stage): number => s.versions.reduce((m, v) => Math.max(m, v.n), 0) + 1

export function stageReducer(s: Stage, a: StageAction): Stage {
  switch (a.kind) {
    case 'ask':
      // one version at a time: asking again while one is on its way changes nothing
      return s.making ? s : { ...s, making: { n: nextNumber(s), asked: a.asked } }
    case 'arrive': {
      // an answer nobody is waiting for (it was cancelled) is dropped
      if (!s.making) return s
      const v: Version = { n: s.making.n, scene: a.scene, asked: s.making.asked, ...(a.plan ? { plan: a.plan } : {}) }
      return { versions: [...s.versions, v], shown: v.n, making: null }
    }
    case 'cancel':
      return s.making ? { ...s, making: null } : s
    case 'show':
      return s.making || !s.versions.some((v) => v.n === a.n) ? s : { ...s, shown: a.n }
  }
}

/** The version that is showing. */
export function shownVersion(s: Stage): Version {
  return s.versions.find((v) => v.n === s.shown) ?? (s.versions[0] as Version)
}
