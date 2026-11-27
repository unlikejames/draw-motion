import type { ExportPlan } from '../../export/types'
import { FORMAT_SIZES } from '../../render/scene'
import type { FormatId } from '../../render/scene'

/** Which of the three sizes a video is, by its shape; null for a custom one. */
export function formatOf(width: number, height: number): FormatId | null {
  const ratio = width / height
  const found = (Object.keys(FORMAT_SIZES) as FormatId[]).find((f) => Math.abs(FORMAT_SIZES[f].width / FORMAT_SIZES[f].height - ratio) < 0.01)
  return found ?? null
}

/**
 * Where the video fits (James, 27 Nov; Figma 363:9392 shows Reels, TikTok, WhatsApp Status for 9:16). 4:5 is the feed post
 * of Instagram and Facebook; 16:9 is YouTube and websites, as the start screen's size cards say. A custom size gets none.
 */
export function readyFor(width: number, height: number): readonly string[] {
  const f = formatOf(width, height)
  if (f === 'reel') return ['Reels', 'TikTok', 'WhatsApp Status']
  if (f === 'post') return ['Instagram feed', 'Facebook']
  if (f === 'wide') return ['YouTube', 'Websites']
  return []
}

/** "2.1 MB", "840 KB" (the real file). */
export function fileSizeText(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1000))} KB`
}

/** "3.0 s · loops", "2.5 s · plays once". */
export function lengthText(plan: Pick<ExportPlan, 'durationMs' | 'loops'>, loops: boolean): string {
  return `${(plan.durationMs / 1000).toFixed(1)} s · ${loops ? 'loops' : 'plays once'}`
}

/** "0:01" from seconds. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * The video's box at its real shape (Figma 363:9393: 252 x 448 for 9:16): 252 wide for a tall or square video, at most
 * 448 high; a wide video gets 336 wide, so it is not tiny.
 */
export function previewSize(width: number, height: number): { width: number; height: number } {
  const ratio = width > 0 && height > 0 ? width / height : 9 / 16
  const w = ratio > 1 ? 336 : 252
  const h = Math.min(448, Math.round(w / ratio))
  return { width: Math.min(w, Math.round(h * ratio)), height: Math.max(1, h) }
}
