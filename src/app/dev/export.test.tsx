import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { GIF_CAP_NOTE, planGif } from '../../export/gif'
import { planExport } from '../../export/plan'
import { H264_SIZE_MESSAGE, MP4_MISSING_MESSAGE } from '../../export/support'
import type { ExportSupport } from '../../export/support'
import type { ExportResult } from '../../export/types'
import { ImageStore } from '../../render/imageStore'
import { makeDevScene } from './devScene'
import { ExportPanel } from './ExportPanel'
import type { ExportPanelProps } from './ExportPanel'
import { IDLE, exportReducer, runExport } from './exportController'
import type { ExportAction, ExportActions, ExportUiState } from './exportController'

const scene = makeDevScene()
const images = new ImageStore()
const noop = () => undefined
const mp4Support: ExportSupport = { kind: 'mp4', codec: 'avc1.640028', bitrate: 6_000_000 }

function fakeActions(overrides: Partial<ExportActions> = {}) {
  const log = { detect: [] as unknown[], mp4: [] as unknown[], gif: [] as unknown[], saved: [] as { name: string; blob: Blob }[] }
  const actions: ExportActions = {
    detect: async (w, h, fps) => {
      log.detect.push([w, h, fps])
      return mp4Support
    },
    mp4: async (s, options) => {
      log.mp4.push(options)
      options.onProgress?.({ frame: 1, total: 2 })
      options.onProgress?.({ frame: 2, total: 2 })
      return { status: 'done', blob: new Blob(['mp4'], { type: 'video/mp4' }), plan: planExport(s, options) }
    },
    gif: async (s, options) => {
      log.gif.push(options)
      options.onProgress?.({ frame: 1, total: 1 })
      return { status: 'done', blob: new Blob(['gif'], { type: 'image/gif' }), plan: planGif(s, options) }
    },
    save: (blob, name) => void log.saved.push({ name, blob }),
    ...overrides,
  }
  return { actions, log }
}

async function run(kind: 'mp4' | 'gif', actions: ExportActions, signal = new AbortController().signal) {
  const seen: ExportAction[] = []
  await runExport(kind, scene, { fps: 30, loops: 2 }, images, signal, (a) => seen.push(a), actions)
  return seen
}

describe('exportReducer', () => {
  it('follows an export from start to done', () => {
    let state: ExportUiState = IDLE
    state = exportReducer(state, { type: 'start', kind: 'mp4' })
    expect(state).toEqual({ phase: 'running', kind: 'mp4', frame: 0, total: 0 })
    state = exportReducer(state, { type: 'progress', frame: 3, total: 9 })
    expect(state).toEqual({ phase: 'running', kind: 'mp4', frame: 3, total: 9 })
    state = exportReducer(state, { type: 'done', kind: 'mp4', fileName: 'a.mp4' })
    expect(state).toEqual({ phase: 'done', kind: 'mp4', fileName: 'a.mp4' })
  })

  it('ignores late progress after the export has ended', () => {
    const cancelled = exportReducer({ phase: 'running', kind: 'gif', frame: 1, total: 2 }, { type: 'cancelled' })
    expect(exportReducer(cancelled, { type: 'progress', frame: 2, total: 2 })).toEqual({ phase: 'cancelled' })
  })

  it('handles unavailable, error and reset', () => {
    expect(exportReducer(IDLE, { type: 'unavailable', message: 'no' })).toEqual({ phase: 'unavailable', message: 'no' })
    expect(exportReducer(IDLE, { type: 'error', kind: 'mp4', message: 'bad' })).toEqual({ phase: 'error', kind: 'mp4', message: 'bad' })
    expect(exportReducer({ phase: 'cancelled' }, { type: 'reset' })).toEqual(IDLE)
  })
})

describe('runExport', () => {
  it('MP4: checks support at the real size, exports, saves the file and reports done', async () => {
    const { actions, log } = fakeActions()
    const seen = await run('mp4', actions)
    expect(log.detect).toEqual([[1080, 1920, 30]])
    expect(log.mp4[0]).toMatchObject({ fps: 30, loops: 2, codec: 'avc1.640028', bitrate: 6_000_000, images })
    expect(log.saved.map((s) => s.name)).toEqual(['draw-motion-1080x1920-30fps.mp4'])
    expect(seen.map((a) => a.type)).toEqual(['start', 'progress', 'progress', 'done'])
    expect(seen[seen.length - 1]).toEqual({ type: 'done', kind: 'mp4', fileName: 'draw-motion-1080x1920-30fps.mp4' })
  })

  it('MP4 not possible: says so, does not export, and saves nothing', async () => {
    const { actions, log } = fakeActions({ detect: async () => ({ kind: 'gif-only', message: MP4_MISSING_MESSAGE }) })
    const seen = await run('mp4', actions)
    expect(seen).toEqual([{ type: 'start', kind: 'mp4' }, { type: 'unavailable', message: MP4_MISSING_MESSAGE }])
    expect(log.mp4).toHaveLength(0)
    expect(log.saved).toHaveLength(0)
  })

  it('GIF: exports at the capped size and saves a .gif', async () => {
    const { actions, log } = fakeActions()
    const seen = await run('gif', actions)
    expect(log.detect).toHaveLength(0)
    expect(log.saved.map((s) => s.name)).toEqual(['draw-motion-270x480-15fps.gif'])
    expect(seen[seen.length - 1]).toMatchObject({ type: 'done', kind: 'gif' })
  })

  it('cancel: reports cancelled and saves nothing', async () => {
    const { actions, log } = fakeActions({ mp4: async () => ({ status: 'cancelled' }) })
    const seen = await run('mp4', actions)
    expect(seen[seen.length - 1]).toEqual({ type: 'cancelled' })
    expect(log.saved).toHaveLength(0)
  })

  it('passes the cancel signal down to the exporter', async () => {
    const controller = new AbortController()
    const { actions, log } = fakeActions()
    await run('mp4', actions, controller.signal)
    expect((log.mp4[0] as { signal: AbortSignal }).signal).toBe(controller.signal)
  })

  it('an export error is reported with its message', async () => {
    const failed: ExportResult = { status: 'error', message: 'hardware encoder lost' }
    const seen = await run('mp4', fakeActions({ mp4: async () => failed }).actions)
    expect(seen[seen.length - 1]).toEqual({ type: 'error', kind: 'mp4', message: 'hardware encoder lost' })
  })

  it('a thrown error never escapes: it becomes an error message', async () => {
    const boom = fakeActions({ detect: async () => { throw new Error('detect blew up') } })
    expect((await run('mp4', boom.actions)).pop()).toEqual({ type: 'error', kind: 'mp4', message: 'detect blew up' })
    const saveFails = fakeActions({ save: () => { throw new Error('disk full') } })
    expect((await run('gif', saveFails.actions)).pop()).toEqual({ type: 'error', kind: 'gif', message: 'disk full' })
  })
})

describe('ExportPanel', () => {
  const props: ExportPanelProps = { support: mp4Support, state: IDLE, fps: 30, loops: 1, onFps: noop, onLoops: noop, onExport: noop, onCancel: noop }
  const render = (over: Partial<ExportPanelProps> = {}) => renderToStaticMarkup(<ExportPanel {...props} {...over} />)

  it('offers Export MP4 with frame rate and length options', () => {
    const html = render()
    expect(html).toContain('>Export MP4<')
    expect(html).not.toContain('Export GIF')
    expect(html).toContain('30 frames per second')
    expect(html).toContain('60 frames per second')
    expect(html).toContain('>1 loop<')
    expect(html).toContain('>10 loops<')
  })

  it('while still checking, MP4 is offered', () => {
    expect(render({ support: null })).toContain('>Export MP4<')
  })

  it('when MP4 is missing, offers GIF instead and names the browsers', () => {
    const html = render({ support: { kind: 'gif-only', message: MP4_MISSING_MESSAGE } })
    expect(html).toContain('Chrome, Edge or Safari')
    expect(html).toContain('>Export GIF<')
    expect(html).not.toContain('Export MP4')
    expect(html).toContain(GIF_CAP_NOTE)
  })

  it('when H.264 is not possible at this size, says so and offers GIF', () => {
    const html = render({ state: { phase: 'unavailable', message: H264_SIZE_MESSAGE } })
    expect(html).toContain(H264_SIZE_MESSAGE)
    expect(html).toContain('>Export GIF<')
  })

  it('shows progress as frame n of total, with Cancel', () => {
    const html = render({ state: { phase: 'running', kind: 'mp4', frame: 3, total: 18 } })
    expect(html).toContain('Frame 3 of 18')
    expect(html).toMatch(/<progress[^>]*max="18"[^>]*value="3"/)
    expect(html).toContain('>Cancel<')
    expect(html).not.toContain('Export MP4')
  })

  it('shows the GIF limits while a GIF is made', () => {
    expect(render({ state: { phase: 'running', kind: 'gif', frame: 1, total: 5 } })).toContain(GIF_CAP_NOTE)
  })

  it('shows a ready message before the first frame', () => {
    expect(render({ state: { phase: 'running', kind: 'mp4', frame: 0, total: 0 } })).toContain('Getting ready')
  })

  it('shows done, cancelled and error states in plain words', () => {
    expect(render({ state: { phase: 'done', kind: 'mp4', fileName: 'x.mp4' } })).toContain('Done. Saved x.mp4.')
    expect(render({ state: { phase: 'cancelled' } })).toContain('Export cancelled. No file was made.')
    const error = render({ state: { phase: 'error', kind: 'mp4', message: 'encoder lost' } })
    expect(error).toContain('The export did not work: encoder lost')
    expect(error).toContain('role="alert"')
    expect(error).toContain('>Export GIF<') // a failed MP4 can still be tried as a GIF
  })

  it('uses plain words', () => {
    expect(render()).not.toMatch(/keyframe|easing|b[ée]zier/i)
  })
})
