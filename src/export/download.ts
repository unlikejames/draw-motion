import type { ExportPlan } from './types'

/** The browser parts of a download. Swapped for fakes in tests. */
export interface DownloadEnv {
  createObjectURL(blob: Blob): string
  revokeObjectURL(url: string): void
  createLink(): { href: string; download: string; click(): void }
  /** Runs `fn` a moment later (so the browser has started the download before the URL is freed). */
  later(fn: () => void): void
}

export function browserDownloadEnv(): DownloadEnv {
  return {
    createObjectURL: (blob) => URL.createObjectURL(blob),
    revokeObjectURL: (url) => URL.revokeObjectURL(url),
    createLink: () => document.createElement('a'),
    later: (fn) => void setTimeout(fn, 1000),
  }
}

/** Offers a file as a download. The file stays on this computer: nothing is uploaded. */
export function saveBlob(blob: Blob, filename: string, env: DownloadEnv = browserDownloadEnv()): void {
  const url = env.createObjectURL(blob)
  const link = env.createLink()
  link.href = url
  link.download = filename
  link.click()
  env.later(() => env.revokeObjectURL(url))
}

/** Example: draw-motion-1080x1920-30fps.mp4 */
export function exportFileName(plan: ExportPlan, extension: 'mp4' | 'gif'): string {
  return `draw-motion-${plan.width}x${plan.height}-${plan.fps}fps.${extension}`
}
