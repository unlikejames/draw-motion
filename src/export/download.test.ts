import { describe, expect, it } from 'vitest'
import { exportFileName, saveBlob } from './download'
import type { DownloadEnv } from './download'
import type { ExportPlan } from './types'

function fakeEnv() {
  const log = { created: [] as Blob[], revoked: [] as string[], clicks: 0, scheduled: [] as (() => void)[] }
  const link = { href: '', download: '', click: () => void log.clicks++ }
  const env: DownloadEnv = {
    createObjectURL: (blob) => {
      log.created.push(blob)
      return 'blob:fake-1'
    },
    revokeObjectURL: (url) => void log.revoked.push(url),
    createLink: () => link,
    later: (fn) => void log.scheduled.push(fn),
  }
  return { env, log, link }
}

describe('saveBlob', () => {
  it('points the link at the file, names it, and clicks it once', () => {
    const { env, log, link } = fakeEnv()
    const blob = new Blob(['x'], { type: 'video/mp4' })
    saveBlob(blob, 'clip.mp4', env)
    expect(log.created).toEqual([blob])
    expect(link.href).toBe('blob:fake-1')
    expect(link.download).toBe('clip.mp4')
    expect(log.clicks).toBe(1)
  })

  it('frees the temporary address later, not straight away', () => {
    const { env, log } = fakeEnv()
    saveBlob(new Blob(['x']), 'a.gif', env)
    expect(log.revoked).toEqual([])
    log.scheduled.forEach((fn) => fn())
    expect(log.revoked).toEqual(['blob:fake-1'])
  })
})

describe('exportFileName', () => {
  const plan: ExportPlan = { width: 1080, height: 1920, fps: 30, loops: 1, lapMs: 1000, durationMs: 1000, frameCount: 30 }

  it('names the file with its size and frame rate', () => {
    expect(exportFileName(plan, 'mp4')).toBe('draw-motion-1080x1920-30fps.mp4')
    expect(exportFileName({ ...plan, width: 270, height: 480, fps: 15 }, 'gif')).toBe('draw-motion-270x480-15fps.gif')
    // Post 4:5
    expect(exportFileName({ ...plan, width: 1080, height: 1350 }, 'mp4')).toBe('draw-motion-1080x1350-30fps.mp4')
  })
})
