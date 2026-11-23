import { exportFileName, saveBlob } from '../../export/download'
import { exportGif } from '../../export/gif'
import { exportMp4 } from '../../export/mp4'
import { planExport } from '../../export/plan'
import { detectExport } from '../../export/support'
import type { ExportOptions, ExportProgress, ExportResult, RunOptions } from '../../export/types'
import type { ImageStore } from '../../render/imageStore'
import type { Scene } from '../../render/scene'
import type { ExportSupport } from '../../export/support'
import type { Mp4Options } from '../../export/mp4'

// TEMPORARY: runs an export for the dev test page and reports where it is.

export type ExportKind = 'mp4' | 'gif'

export type ExportUiState =
  | { phase: 'idle' }
  | { phase: 'running'; kind: ExportKind; frame: number; total: number }
  | { phase: 'done'; kind: ExportKind; fileName: string }
  | { phase: 'cancelled' }
  | { phase: 'unavailable'; message: string }
  | { phase: 'error'; kind: ExportKind; message: string }

export type ExportAction =
  | { type: 'start'; kind: ExportKind }
  | { type: 'progress'; frame: number; total: number }
  | { type: 'done'; kind: ExportKind; fileName: string }
  | { type: 'cancelled' }
  | { type: 'unavailable'; message: string }
  | { type: 'error'; kind: ExportKind; message: string }
  | { type: 'reset' }

export const IDLE: ExportUiState = { phase: 'idle' }

export function exportReducer(state: ExportUiState, action: ExportAction): ExportUiState {
  switch (action.type) {
    case 'start':
      return { phase: 'running', kind: action.kind, frame: 0, total: 0 }
    case 'progress':
      return state.phase === 'running' ? { ...state, frame: action.frame, total: action.total } : state
    case 'done':
      return { phase: 'done', kind: action.kind, fileName: action.fileName }
    case 'cancelled':
      return { phase: 'cancelled' }
    case 'unavailable':
      return { phase: 'unavailable', message: action.message }
    case 'error':
      return { phase: 'error', kind: action.kind, message: action.message }
    case 'reset':
      return IDLE
  }
}

/** The pieces an export needs. Tests pass fakes. */
export interface ExportActions {
  detect(width: number, height: number, fps: number): Promise<ExportSupport>
  mp4(scene: Scene, options: Mp4Options): Promise<ExportResult>
  gif(scene: Scene, options: ExportOptions & RunOptions): Promise<ExportResult>
  save(blob: Blob, fileName: string): void
}

export const realActions: ExportActions = {
  detect: (w, h, fps) => detectExport(w, h, fps),
  mp4: (scene, options) => exportMp4(scene, options),
  gif: (scene, options) => exportGif(scene, options),
  save: (blob, fileName) => saveBlob(blob, fileName),
}

/**
 * Runs one export and reports each step through `dispatch`.
 * MP4 first checks that the browser can make one; if not, it reports `unavailable` and the page offers GIF.
 * A finished file is saved to the user's computer. Nothing is uploaded.
 */
export async function runExport(
  kind: ExportKind,
  scene: Scene,
  settings: ExportOptions,
  images: ImageStore,
  signal: AbortSignal,
  dispatch: (action: ExportAction) => void,
  actions: ExportActions = realActions,
): Promise<void> {
  dispatch({ type: 'start', kind })
  const onProgress = (p: ExportProgress) => dispatch({ type: 'progress', frame: p.frame, total: p.total })
  try {
    let result: ExportResult
    if (kind === 'mp4') {
      const plan = planExport(scene, settings)
      const support = await actions.detect(plan.width, plan.height, settings.fps)
      if (support.kind !== 'mp4') {
        dispatch({ type: 'unavailable', message: support.message })
        return
      }
      result = await actions.mp4(scene, { ...settings, images, signal, onProgress, codec: support.codec, bitrate: support.bitrate })
    } else {
      result = await actions.gif(scene, { ...settings, images, signal, onProgress })
    }

    if (result.status === 'done') {
      const fileName = exportFileName(result.plan, kind)
      actions.save(result.blob, fileName)
      dispatch({ type: 'done', kind, fileName })
    } else if (result.status === 'cancelled') {
      dispatch({ type: 'cancelled' })
    } else {
      dispatch({ type: 'error', kind, message: result.message })
    }
  } catch (e) {
    dispatch({ type: 'error', kind, message: e instanceof Error && e.message ? e.message : 'The export stopped unexpectedly.' })
  }
}
