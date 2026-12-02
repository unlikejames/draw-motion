// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../render/testCtx'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { withBackground } from '../store/testScene'
import { buildTemplate } from '../templates/templates'
import { Editor } from './Editor'
import { makeSampleScene } from './sampleScene'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function setup() {
  const store = createEditorStore(makeSampleScene()) // Wide 1920 x 1080
  render(
    <EditorStoreProvider store={store}>
      <Editor loadImages={() => Promise.resolve()} />
    </EditorStoreProvider>,
  )
  return store
}
const openWindow = () => fireEvent.click(screen.getByRole('button', { name: 'Create new scene' }))
const dialog = () => screen.getByRole('dialog', { name: 'New scene' })

describe('New scene window (Figma 05, 90:1120; R8.2)', () => {
  it('shows the formats (the current scene\'s chosen), + Custom size, the five templates, the preview, name, size, Cancel and Create scene', () => {
    setup()
    openWindow()
    const d = within(dialog())
    expect(d.getAllByRole('radio').slice(0, 3).map((r) => r.textContent)).toEqual(['Reel 9:16', 'Post 4:5', 'Wide 16:9'])
    expect(d.getByRole('radio', { name: 'Wide 16:9' }).getAttribute('aria-checked')).toBe('true')
    expect(d.getByRole('button', { name: '+ Custom size' })).toBeTruthy()
    expect(within(d.getByRole('radiogroup', { name: 'Templates' })).getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual([
      'Blank canvas',
      'New this week',
      'Fresh kicks',
      'Glow Studio',
      'Juicy burgers',
    ])
    expect((d.getByRole('textbox') as HTMLInputElement).value).toBe('Scene 2')
    expect(d.getByRole('radio', { name: 'New this week' }).getAttribute('aria-checked')).toBe('true') // as in Figma 05
    expect(d.getByText('1920 × 1080 px')).toBeTruthy()
    fireEvent.click(d.getByRole('radio', { name: 'Fresh kicks' }))
    // no line about the template (James, 28 Nov): its name only
    expect(d.queryByText(/Swoops in on a curved path/)).toBeNull()
    expect(dialog().querySelector('.dm-newscene__about')).toBeNull()
    fireEvent.click(d.getByRole('radio', { name: 'Reel 9:16' }))
    expect(d.getByText('1080 × 1920 px')).toBeTruthy()
    expect(d.getByRole('button', { name: 'Pause the preview' })).toBeTruthy()
  })

  it('the tiles are the start screen\'s square tiles at the picked size, 136 wide; no "Best for" line (James, 28 Nov)', () => {
    setup()
    openWindow()
    const d = within(dialog())
    const box = dialog()
    const kinds = () => [...box.querySelectorAll('.dm-ttile')].map((t) => t.getAttribute('data-mockup'))
    expect(d.queryByText(/Best for/)).toBeNull()
    expect(kinds()).toEqual(['blank', 'wide', 'wide', 'wide', 'wide'])
    expect(Number((box.querySelector('.dm-ttile') as HTMLElement).style.zoom) * 188).toBeCloseTo(136, 2)
    expect(box.querySelectorAll('.dm-ttile--glass')).toHaveLength(5)
    // the chosen one has the picked edge
    expect(d.getByRole('radio', { name: 'New this week' }).querySelector('.dm-ttile--picked')).toBeTruthy()
    expect(box.querySelectorAll('.dm-ttile--picked')).toHaveLength(1)
    fireEvent.click(d.getByRole('radio', { name: 'Post 4:5' }))
    expect(d.getByText('1080 × 1350 px')).toBeTruthy()
    expect(kinds()).toEqual(['blank', 'post', 'post', 'post', 'post'])
    fireEvent.click(d.getByRole('radio', { name: 'Reel 9:16' }))
    expect(d.getByText('1080 × 1920 px')).toBeTruthy()
    expect(kinds()).toEqual(['blank', 'reel', 'reel', 'reel', 'reel'])
  })

  it('Create scene adds it after the current one, with its name, and puts it on the canvas (R8.3)', () => {
    const store = setup()
    act(() => store.getState().edit(withBackground('#111111'))) // the first scene has a history of its own
    openWindow()
    const d = within(dialog())
    fireEvent.click(d.getByRole('radio', { name: 'Post 4:5' }))
    fireEvent.click(d.getByRole('radio', { name: 'Juicy burgers' }))
    fireEvent.change(d.getByRole('textbox'), { target: { value: 'Ending' } })
    fireEvent.click(d.getByRole('button', { name: 'Create scene' }))
    expect(screen.queryByRole('dialog', { name: 'New scene' })).toBeNull()
    const s = store.getState()
    expect(s.scenes.map((x) => x.name)).toEqual(['Scene 1', 'Ending'])
    expect(s.document).toEqual(buildTemplate('winding-rise', 'post'))
    expect(s.undoStack).toHaveLength(0)
    expect(screen.getByText('Ending', { selector: '.dm-stage__label--on .dm-stage__name' })).toBeTruthy() // the label above the canvas (R8.4)
    // added to the right of the last scene (Figma 324:6125)
    expect(s.currentSceneId).toBe(s.scenes[1]?.id)
  })

  it('a custom size is typed in (16-4096)', () => {
    const store = setup()
    openWindow()
    const d = within(dialog())
    fireEvent.click(d.getByRole('radio', { name: 'Blank canvas' }))
    fireEvent.click(d.getByRole('button', { name: '+ Custom size' }))
    const w = d.getByLabelText('Custom width')
    fireEvent.change(w, { target: { value: '800' } })
    fireEvent.blur(w)
    fireEvent.click(d.getByRole('button', { name: 'Create scene' }))
    expect(store.getState().document).toMatchObject({ width: 800, height: 1080, paths: [] })
  })

  it('Escape, the x and Cancel close it without a change; focus goes back to Create new scene', () => {
    const store = setup()
    for (const close of [() => fireEvent.keyDown(window, { key: 'Escape' }), () => fireEvent.click(screen.getByRole('button', { name: 'Close' })), () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))]) {
      openWindow()
      close()
      expect(screen.queryByRole('dialog', { name: 'New scene' })).toBeNull()
    }
    expect(store.getState().scenes).toHaveLength(1)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Create new scene' }))
  })
})

describe('path lines show in the scene being edited only (James, 2026-11-27)', () => {
  it('a frame draws the dashed lines of the active scene; the scene beside it draws none', async () => {
    const fake = createFakeCtx()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fake.ctx as unknown as CanvasRenderingContext2D)
    const store = setup()
    act(() => store.getState().addScene(makeSampleScene(), 'Second'))
    const visible = store.getState().document.paths.filter((p) => p.showLine !== false).length
    expect(visible).toBeGreaterThan(0)
    // the last full frame: everything after its last clearRect
    await new Promise((r) => setTimeout(r, 50))
    const start = fake.calls.map((c) => c[0]).lastIndexOf('clearRect')
    const frame = fake.calls.slice(start)
    const dashed = frame.filter((c) => c[0] === 'setLineDash' && (c[1] as number[]).length === 2)
    expect(dashed).toHaveLength(visible) // the other scene (the same sample, so as many paths) adds none
  })
})

describe('scenes side by side (Figma 324:6125; replaces the scene tabs)', () => {
  it('every scene has its name above it; the active one is marked; a click on another scene\'s name makes it active', () => {
    const store = setup()
    act(() => {
      store.getState().addScene(buildTemplate('blank', 'reel'), 'Intro')
    })
    // no scene tabs any more
    expect(screen.queryByRole('navigation', { name: 'Scenes' })).toBeNull()
    const names = () => [...document.querySelectorAll('.dm-stage__label')].map((l) => [l.textContent, l.classList.contains('dm-stage__label--on')])
    expect(names()).toEqual([
      ['Scene 1', false],
      ['Intro', true],
    ])
    expect(document.querySelector('.dm-stage__ring')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Scene 1: make this the scene being edited/ }))
    expect(store.getState().currentSceneId).toBe('scene-1')
    expect(store.getState().document.width).toBe(1920)
    expect(screen.getByText('Scene 1', { selector: '.dm-stage__label--on .dm-stage__name' })).toBeTruthy()
  })

  it('a double-click on a scene\'s name renames it (Enter keeps, Escape cancels)', () => {
    const store = setup()
    const name = () => screen.getByRole('button', { name: /^Scene 1, the scene being edited/ })
    fireEvent.doubleClick(name())
    const input = screen.getByRole('textbox', { name: 'Scene name' })
    fireEvent.change(input, { target: { value: 'Intro' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(store.getState().scenes[0]?.name).toBe('Intro')
    fireEvent.doubleClick(screen.getByRole('button', { name: /^Intro, the scene being edited/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Scene name' }), { target: { value: 'Nope' } })
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Scene name' }), { key: 'Escape' })
    expect(store.getState().scenes[0]?.name).toBe('Intro')
  })

  it('a press anywhere on another scene makes it active, and no tool acts on that press', () => {
    const store = setup()
    act(() => {
      store.getState().addScene(buildTemplate('blank', 'reel'), 'Intro')
      store.getState().switchScene('scene-1')
    })
    const view = store.getState().view
    const canvas = document.querySelector('.dm-workspace__canvas') as HTMLElement
    // the workspace is 1440 x 1024 in jsdom: find Intro's place from the row
    const label = document.querySelector('[data-scene]:not(.dm-stage__label--on)') as HTMLElement
    const left = parseFloat(label.style.left) * 0.9 + 20
    const top = parseFloat(label.style.top) * 0.9 + 60
    fireEvent.pointerDown(canvas, { clientX: left, clientY: top, button: 0 })
    expect(store.getState().currentSceneId).not.toBe('scene-1')
    expect(store.getState().document.paths).toHaveLength(0)
    expect(store.getState().undoStack).toHaveLength(0)
    expect(view).toBeNull() // Fit stays Fit
  })
})
