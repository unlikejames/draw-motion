import type { ImageStore } from '../render/imageStore'

export type Fps = 30 | 60

export interface ExportOptions {
  fps: Fps
  /** Length in whole laps (a lap includes its pauses). */
  loops: number
}

/** What an export will produce. Pure data. */
export interface ExportPlan {
  /** Pixel size of the video, always even. */
  width: number
  height: number
  fps: number
  loops: number
  /** Length of one lap in ms. */
  lapMs: number
  durationMs: number
  frameCount: number
}

export interface ExportProgress {
  frame: number
  total: number
}

export type ExportResult =
  | { status: 'done'; blob: Blob; plan: ExportPlan }
  | { status: 'cancelled' }
  | { status: 'error'; message: string }

/** Settings shared by the MP4 and GIF exporters. */
export interface RunOptions {
  images: ImageStore
  signal?: AbortSignal
  onProgress?: (progress: ExportProgress) => void
}
