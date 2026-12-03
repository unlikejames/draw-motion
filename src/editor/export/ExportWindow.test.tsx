// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makePath } from '../../engine/testHelpers'
import { MP4_MISSING_MESSAGE } from '../../export/support'
import type { ExportResult } from '../../export/types'
import { createFakeCtx } from '../../render/testCtx'
import { ImageStore } from '../../render/imageStore'
import type { MotionObject, Scene } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore, sceneDisplayName } from '../../store/editorStore'
import { buildTemplate } from '../../templates/templates'
import { FontLibraryProvider } from '../fonts/FontContext'
import { FontLibrary } from '../fonts/fonts'
import cauldronSvg from '../assets/figma/export-cauldron.svg?raw'
import editorCss from '../editor.css?raw'
import { ExportWindow } from './ExportWindow'
import { expectedBytes, fileNameFor, lapsFor, planFor, runExportJob, sizeLabel, sizeName, timeLeftLabel } from './exportJob'
import type { ExportDeps } from './exportJob'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const once: Scene = { width: 1080, height: 1920, background: '#fff', paths: [makePath({ id: 'a', motion: { speed: 71 } })], objects: [] }

/** Fake exporters: report each frame, then hand back a small file; they record what they were asked to draw. */
function fakeDeps(opts: { mp4?: boolean; hold?: boolean } = {}): ExportDeps & { drawn: Scene[] } {
  const drawn: Scene[] = []
  const run = async (scene: Scene, o: { fps: number; loops: number; signal?: AbortSignal; onProgress?: (p: { frame: number; total: number }) => void }): Promise<ExportResult> => {
    drawn.push(scene)
    const plan = planFor(scene, { fps: o.fps as 30 })
    for (let f = 1; f <= 3; f++) {
      if (opts.hold) await new Promise((r) => setTimeout(r, 30))
      if (o.signal?.aborted) return { status: 'cancelled' }
      o.onProgress?.({ frame: f, total: 3 })
    }
    return { status: 'done', blob: new Blob(['v']), plan }
  }
  return {
    drawn,
    detect: async () => (opts.mp4 === false ? { kind: 'gif-only', message: MP4_MISSING_MESSAGE } : { kind: 'mp4', codec: 'avc1', bitrate: 1 }),
    mp4: run,
    gif: run,
    now: () => 0,
  }
}

function setup(scenes: { scene: Scene; name: string }[], deps = fakeDeps(), ids?: string[], before?: (store: ReturnType<typeof createEditorStore>) => void) {
  const store = createEditorStore(scenes[0]?.scene ?? once, { sceneName: scenes[0]?.name })
  for (const s of scenes.slice(1)) store.getState().addScene(s.scene, s.name)
  before?.(store)
  const save = vi.fn()
  const onClose = vi.fn()
  render(
    <FontLibraryProvider library={new FontLibrary({ addStylesheet: () => undefined, load: () => Promise.resolve(true) })}>
      <EditorStoreProvider store={store}>
        <ExportWindow sceneIds={ids ?? store.getState().scenes.map((s) => s.id)} onClose={onClose} deps={deps} save={save} />
      </EditorStoreProvider>
    </FontLibraryProvider>,
  )
  return { store, save, onClose, deps }
}

describe('Export window settings (Figma 09, R9.1)', () => {
  it("James's window (602:5624): the scene playing, its name, Size, Format, Frame rate and Quality switches, the expected size and Export MP4", async () => {
    setup([{ scene: once, name: 'Intro' }])
    expect(screen.getByRole('heading', { name: 'Intro' })).toBeTruthy()
    // its own class: ".dm-export" is the top bar's Export button; the same frame as the done window
    expect(screen.getByRole('dialog').className).toBe('dm-exportwin dm-exportwin--done dm-exportwin--settings dm-window')
    expect(screen.getByRole('img', { name: 'Preview of your video' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^(Pause|Play) the preview$/ })).toBeTruthy()
    expect([...document.querySelectorAll('.dm-done__row dt')].map((d) => d.textContent)).toEqual(['Size', 'Format', 'Frame rate', 'Quality'])
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull() // the x closes it
    for (const g of ['Format', 'Frame rate', 'Quality']) expect(screen.getByRole('radiogroup', { name: g })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'MP4 video' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: '30 fps' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'High' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('1080 × 1920')).toBeTruthy()
    expect(screen.getByText(/^About \d+ (MB|KB)$/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Export MP4' })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'GIF' }))
    expect(screen.getByRole('button', { name: 'Export GIF' })).toBeTruthy()
  })

  it('without MP4 support it picks GIF and says so (R9.2)', async () => {
    setup([{ scene: once, name: 'Intro' }], fakeDeps({ mp4: false }))
    expect(await screen.findByText(MP4_MISSING_MESSAGE)).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'GIF' }).getAttribute('aria-checked')).toBe('true')
    expect((screen.getByRole('radio', { name: 'MP4 video' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('the x and Escape close it', () => {
    const { onClose } = setup([{ scene: once, name: 'Intro' }])
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})

describe('the cauldron glow breathes while it renders (James, 27 Nov)', () => {
  const rule = (sel: string) => new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*{([^}]*)}`).exec(editorCss)?.[1] ?? ''
  it('2.4 s a breath, ease-in-out, forever: the glow grows stronger and fades back, never flashing', () => {
    expect(rule('.dm-cauldron--bubbling #Vector')).toMatch(/animation:\s*dm-glow-breathe 2\.4s ease-in-out infinite/)
    expect(rule('.dm-cauldron--bubbling #paint0_radial_0_4 stop:first-child')).toMatch(/animation:\s*dm-glow-deepen 2\.4s ease-in-out infinite/)
    // the same at the start and the end of a breath, strongest halfway: no jump when it loops
    const frames = (name: string) => new RegExp(`@keyframes ${name}\\s*{\\s*0%,\\s*100%\\s*{\\s*([a-z-]+):\\s*([\\d.]+);\\s*}\\s*50%\\s*{\\s*\\1:\\s*([\\d.]+);`).exec(editorCss)
    const breathe = frames('dm-glow-breathe')
    const deepen = frames('dm-glow-deepen')
    expect(breathe?.[1]).toBe('opacity')
    expect(Number(breathe?.[3])).toBeGreaterThan(Number(breathe?.[2]))
    expect(deepen?.[1]).toBe('stop-opacity')
    expect(Number(deepen?.[2])).toBe(0.45) // the Figma centre stop at rest
    expect(Number(deepen?.[3])).toBeGreaterThan(0.45)
    // the export file never holds the cauldron: it is the window's art only
    expect(cauldronSvg).toMatch(/<radialGradient id="paint0_radial_0_4"[\s\S]*?<stop stop-color="#22C55E" stop-opacity="0.45"\/>/)
  })
})

describe('rendering and done (Figma 09b, 09c; R9.3, R9.4)', () => {
  it('renders in the done window itself (Figma 540:11616): the scene dimmed, the percent and bar, the known rows, Cancel export; then Download', async () => {
    const { save } = setup([{ scene: once, name: 'Intro' }], fakeDeps({ hold: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Export MP4' }))
    const bar = await screen.findByRole('progressbar', { name: 'Export progress' })
    expect(bar).toBeTruthy()
    expect(screen.getByText(/^\d+%$/)).toBeTruthy()
    expect(screen.getByRole('dialog').className).toBe('dm-exportwin dm-exportwin--done dm-window')
    // no extra words while it renders: no frame count, no "Keep this tab open", no file size yet, no cauldron
    expect(screen.queryByText(/Rendering frame|Keep this tab open|Brewing/)).toBeNull()
    expect([...document.querySelectorAll('.dm-done__row dt')].map((d) => d.textContent)).toEqual(['Size', 'Length', 'Frame rate'])
    expect(document.querySelector('.dm-cauldron')).toBeNull()
    expect(screen.getByRole('button', { name: 'Cancel export' })).toBeTruthy()
    // the done window, v3 (Figma 363:9392): the project name as the title, the scene line, the spec sheet
    expect(await screen.findByRole('heading', { name: 'Intro' })).toBeTruthy()
    // no filler line under it (James, 28 Nov)
    expect(screen.queryByText(/fresh out of the cauldron/)).toBeNull()
    expect(save).not.toHaveBeenCalled() // nothing is saved until Download
    fireEvent.click(await screen.findByRole('button', { name: 'Download MP4' }))
    expect(save).toHaveBeenCalledWith(expect.any(Blob), 'draw-motion-1080x1920-30fps.mp4')
  })

  it('done v3: the video plays on a loop, with pause and play; spec sheet from the real file; no Ready for tags; x closes', async () => {
    const { onClose } = setup([{ scene: once, name: 'Intro' }])
    fireEvent.click(screen.getByRole('button', { name: 'Export MP4' }))
    await screen.findByRole('heading', { name: 'Intro' })
    const win = screen.getByRole('dialog')
    expect(win.className).toBe('dm-exportwin dm-exportwin--done dm-window')
    const v = win.querySelector('video') as HTMLVideoElement
    expect(v).not.toBeNull()
    expect([v.autoplay, v.loop, v.muted]).toEqual([true, true, true])
    // pause and play
    v.pause = vi.fn()
    v.play = vi.fn(() => Promise.resolve())
    fireEvent.click(screen.getByRole('button', { name: 'Pause the video' }))
    expect(v.pause).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Play the video' }))
    expect(v.play).toHaveBeenCalled()
    // the time under it follows the video
    Object.defineProperty(v, 'currentTime', { value: 1.2, configurable: true })
    Object.defineProperty(v, 'duration', { value: 3, configurable: true })
    fireEvent.timeUpdate(v)
    expect(screen.getByText('0:01 / 0:03')).toBeTruthy()
    // the spec sheet, from the export itself
    const rows = [...win.querySelectorAll('.dm-done__row')].map((r) => [r.querySelector('dt')?.textContent, r.querySelector('dd')?.textContent])
    // the name once, as the title: no file name row (James, 2 Dec)
    expect(rows.map((r) => r[0])).toEqual(['Size', 'Length', 'Frame rate', 'File size'])
    expect(rows[0]?.[1]).toBe('1080 × 1920')
    expect(rows[1]?.[1]).toMatch(/^\d+\.\d s · (loops|plays once)$/)
    expect(rows[2]?.[1]).toBe('30 fps')
    expect(rows[3]?.[1]).toBe('1 KB')
    expect(win.querySelectorAll('.dm-done__tag')).toHaveLength(0)
    expect(screen.queryByText('Ready for')).toBeNull()
    // no ghost, no sparkles, no "Back to editing", no "Exported just now", no old "is ready" line
    expect(screen.queryByText(/Back to editing|Exported just now|is ready/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('done looks as in Figma "Apple look" 13 (400:29519)', () => {
    const rule = (sel: string) => new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*{([^}]*)}`).exec(editorCss)?.[1] ?? ''
    // no outer padding; a full-height #1C1917 panel on the left with 20 px round the video
    expect(rule('.dm-done')).toMatch(/align-items:\s*stretch;[\s\S]*gap:\s*28px/)
    expect(rule('.dm-done')).not.toMatch(/padding/)
    expect(rule('.dm-done__stage')).toMatch(/padding:\s*20px;[\s\S]*background:\s*var\(--dm-panel\)/)
    expect(rule('.dm-done__details')).toMatch(/justify-content:\s*center;[\s\S]*gap:\s*var\(--dm-win-gap\);[\s\S]*width:\s*348px;[\s\S]*padding:\s*var\(--dm-win-pad-top\) var\(--dm-win-pad\) var\(--dm-win-pad\) 0/)
    expect(rule('.dm-exportwin--done')).toMatch(/border-radius:\s*var\(--dm-win-radius\)[\s\S]*box-shadow:\s*0 24px 60px 0 rgb\(0 0 0 \/ 50%\)/)
    expect(rule('.dm-exportwin')).toMatch(/overflow:\s*hidden/) // the panel follows the window's left corners
    expect(rule('.dm-done__close')).toMatch(/top:\s*20px;\s*right:\s*20px/)
    expect(rule('.dm-done__video')).toMatch(/border-radius:\s*14px/)
    expect(rule('.dm-done__title')).toMatch(/font:\s*500 24px\/39px[\s\S]*letter-spacing:\s*-0\.007em[\s\S]*text-overflow:\s*ellipsis;[\s\S]*white-space:\s*nowrap/)
    expect(rule('.dm-done__sheet')).toMatch(/padding:\s*var\(--dm-info-pad\);[\s\S]*border:\s*1px solid rgb\(235 235 235 \/ 10%\);[\s\S]*border-radius:\s*var\(--dm-info-radius\);[\s\S]*background:\s*var\(--dm-info-fill\)/)
    expect(rule('.dm-done__row')).toMatch(/height:\s*var\(--dm-info-row\);[\s\S]*border-bottom:\s*1px solid rgb\(235 235 235 \/ 5%\)/)
    expect(rule('.dm-done__download')).toMatch(/width:\s*100%[\s\S]*height:\s*var\(--dm-btn-main-h\)[\s\S]*border-radius:\s*var\(--dm-pill\);[\s\S]*background:\s*#6b3fd8[\s\S]*font:\s*var\(--dm-btn-main-font\)/)
    expect(rule('.dm-done__close')).toMatch(/width:\s*28px;[\s\S]*height:\s*28px;[\s\S]*border-radius:\s*8px/)
    expect(rule('.dm-done__controls')).toMatch(/linear-gradient\(to bottom, rgb\(0 0 0 \/ 0%\), rgb\(0 0 0 \/ 65%\)\)/)
  })

  it('Cancel export stops at once; nothing is saved', async () => {
    const { save } = setup([{ scene: once, name: 'Intro' }], fakeDeps({ hold: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Export MP4' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel export' }))
    expect(screen.getByRole('button', { name: 'Export MP4' })).toBeTruthy()
    await act(() => new Promise((r) => setTimeout(r, 150)))
    expect(screen.queryByText('Your MP4 is ready')).toBeNull()
    expect(save).not.toHaveBeenCalled()
  })

  it('several ticked scenes make one file each, named after the scene; hidden paths are left out', async () => {
    const deps = fakeDeps()
    const two = { ...once, paths: [makePath({ id: 'x' }), makePath({ id: 'y' })] }
    const { save } = setup([{ scene: once, name: 'Intro' }, { scene: two, name: 'Big sale' }], deps, undefined, (st) => st.getState().toggleHidden('y')) // on the canvas now: Big sale
    expect(screen.getByRole('heading', { name: '2 scenes' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Export MP4' }))
    expect(await screen.findByRole('button', { name: 'Download 2 MP4s' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Download 2 MP4s' }))
    expect(save.mock.calls.map((c) => c[1])).toEqual(['intro-draw-motion-1080x1920-30fps.mp4', 'big-sale-draw-motion-1080x1920-30fps.mp4'])
    expect(deps.drawn[1]?.paths.map((p) => p.id)).toEqual(['x'])
  })

  it('only the scenes ticked in the popover are exported', async () => {
    const deps = fakeDeps()
    const { store } = setup([{ scene: once, name: 'Intro' }, { scene: once, name: 'Two' }], deps, ['scene-1'])
    void store
    expect(screen.getByRole('heading', { name: 'Intro' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Export MP4' }))
    await screen.findByRole('button', { name: 'Download MP4' })
    expect(deps.drawn).toHaveLength(1)
  })
})

describe('export maths', () => {
  it('a motion that plays once is one lap; a loop gets whole laps for about 6 s', () => {
    expect(lapsFor(once)).toBe(1)
    expect(lapsFor(buildTemplate('price-tag-drop', 'reel'))).toBeGreaterThanOrEqual(2)
    const plan = planFor(buildTemplate('logo-pop', 'reel'), { fps: 30 })
    expect(plan.durationMs).toBeGreaterThan(4500)
    expect(plan.durationMs).toBeLessThan(7500)
  })

  it('sizes, labels and names', () => {
    expect(sizeName(1080, 1920)).toBe('Reel 9:16')
    expect(sizeName(1920, 1080)).toBe('Wide 16:9')
    expect(sizeName(1080, 1350)).toBe('Post 4:5')
    expect(sizeName(1080, 1080)).toBe('Custom size')
    expect(sizeName(800, 600)).toBe('Custom size')
    expect(sizeLabel(4_200_000)).toBe('About 4 MB')
    expect(sizeLabel(300_000)).toBe('About 300 KB')
    expect(timeLeftLabel(1000, 10, 30)).toBe('about 2 seconds left')
    expect(fileNameFor({ width: 2, height: 2, fps: 30, loops: 1, lapMs: 1, durationMs: 1, frameCount: 1 }, 'gif', 'Scene 1 · Intro!', true)).toBe('scene-1-intro-draw-motion-2x2-30fps.gif')
  })

  it('[PBT] High is never smaller than Standard, and 60 fps MP4 never smaller than 30 fps', () => {
    fc.assert(
      fc.property(fc.integer({ min: 16, max: 4096 }), fc.integer({ min: 16, max: 4096 }), fc.constantFrom('mp4' as const, 'gif' as const), (w, h, format) => {
        const s = [{ ...once, width: w, height: h }]
        const std = expectedBytes(s, { format, fps: 30, quality: 'standard' })
        const high = expectedBytes(s, { format, fps: 30, quality: 'high' })
        return high >= std && (format === 'gif' || expectedBytes(s, { format, fps: 60, quality: 'standard' }) >= std)
      }),
    )
  })

  it('progress counts frames across every scene', async () => {
    const seen: number[] = []
    const res = await runExportJob(
      [
        { id: 'a', name: 'A', scene: once },
        { id: 'b', name: 'B', scene: once },
      ],
      { format: 'gif', fps: 30, quality: 'standard' },
      new ImageStore(),
      new AbortController().signal,
      (done) => seen.push(done),
      fakeDeps(),
    )
    expect(res.status).toBe('done')
    expect(seen[0]).toBe(0)
    expect(seen.at(-1)).toBe(seen.at(-1))
    expect(Math.max(...seen)).toBeGreaterThan(3)
    expect([...seen].sort((a, b) => a - b)).toEqual(seen) // never goes back
  })
})

describe('opened from the Export popover', () => {
  it('Export in the popover opens the window for the ticked scenes; closing gives focus back to Export', async () => {
    const { TopBar } = await import('../TopBar')
    const store = createEditorStore(once)
    render(
      <EditorStoreProvider store={store}>
        <TopBar />
      </EditorStoreProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Export video' })).getByRole('button', { name: 'Export 1 scene' }))
    expect(screen.getByRole('heading', { name: 'Scene 1' })).toBeTruthy()
    // opening focuses the window itself, not its first button, so no ring shows until Tab
    const win = screen.getByRole('dialog', { name: 'Export Scene 1' })
    expect(document.activeElement).toBe(win)
    fireEvent.keyDown(win, { key: 'Tab', shiftKey: true })
    expect(document.activeElement?.tagName).toBe('BUTTON')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Export' })))
  })

  it('a renamed scene shows only its own name in the list, the window title and the file names (James, 2026-11-27)', async () => {
    const { TopBar } = await import('../TopBar')
    const store = createEditorStore(once)
    act(() => {
      store.getState().addScene(once)
      store.getState().renameScene(store.getState().scenes[1]?.id ?? '', 'James')
      store.getState().switchScene(store.getState().scenes[1]?.id ?? '')
    })
    render(
      <EditorStoreProvider store={store}>
        <TopBar />
      </EditorStoreProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    const pop = screen.getByRole('dialog', { name: 'Export video' })
    expect(within(pop).getByRole('checkbox', { name: 'James' })).toBeTruthy()
    expect(within(pop).getByRole('checkbox', { name: 'Scene 1' })).toBeTruthy()
    fireEvent.click(within(pop).getByRole('button', { name: 'Export 1 scene' }))
    expect(screen.getByRole('heading', { name: 'James' })).toBeTruthy()
    const plan = { width: 2, height: 2, fps: 30, loops: 1, lapMs: 1, durationMs: 1, frameCount: 1 }
    expect(fileNameFor(plan, 'mp4', sceneDisplayName('James', 2), true)).toBe('james-draw-motion-2x2-30fps.mp4')
    expect(fileNameFor(plan, 'mp4', sceneDisplayName('Scene 1', 0), true)).toBe('scene-1-draw-motion-2x2-30fps.mp4')
  })
})

// keep the type import used
export type { MotionObject }
