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
      'Product reveal',
      'Price-tag drop',
      'Phone slide-in',
      'Logo pop',
    ])
    expect((d.getByRole('textbox') as HTMLInputElement).value).toBe('Scene 2')
    expect(d.getByRole('radio', { name: 'Product reveal' }).getAttribute('aria-checked')).toBe('true') // as in Figma 05
    expect(d.getByText('1920 × 1080 px')).toBeTruthy()
    fireEvent.click(d.getByRole('radio', { name: 'Product reveal' }))
    expect(d.getByText(/Swoops in on a curved path/)).toBeTruthy()
    fireEvent.click(d.getByRole('radio', { name: 'Reel 9:16' }))
    expect(d.getByText('1080 × 1920 px')).toBeTruthy()
    expect(d.getByRole('button', { name: 'Pause the preview' })).toBeTruthy()
  })

  it('the tiles are the start screen\'s square tiles at the picked size, 136 wide; a line under the sizes says what each is for (v8)', () => {
    setup()
    openWindow()
    const d = within(dialog())
    const box = dialog()
    const kinds = () => [...box.querySelectorAll('.dm-ttile')].map((t) => t.getAttribute('data-mockup'))
    expect(d.getByText('Best for YouTube and websites · 1920 × 1080')).toBeTruthy()
    expect(kinds()).toEqual(['blank', 'wide', 'wide', 'wide', 'wide'])
    expect(Number((box.querySelector('.dm-ttile') as HTMLElement).style.zoom) * 188).toBeCloseTo(136, 2)
    expect(box.querySelectorAll('.dm-ttile--glass')).toHaveLength(5)
    // the chosen one has the picked edge
    expect(d.getByRole('radio', { name: 'Product reveal' }).querySelector('.dm-ttile--picked')).toBeTruthy()
    expect(box.querySelectorAll('.dm-ttile--picked')).toHaveLength(1)
    fireEvent.click(d.getByRole('radio', { name: 'Post 4:5' }))
    expect(d.getByText('Best for Instagram and Facebook feeds · 1080 × 1350')).toBeTruthy()
    expect(kinds()).toEqual(['blank', 'post', 'post', 'post', 'post'])
    fireEvent.click(d.getByRole('radio', { name: 'Reel 9:16' }))
    expect(d.getByText('Best for TikTok, Reels and Status · 1080 × 1920')).toBeTruthy()
    expect(kinds()).toEqual(['blank', 'reel', 'reel', 'reel', 'reel'])
  })

  it('Create scene adds it after the current one, with its name, and puts it on the canvas (R8.3)', () => {
    const store = setup()
    act(() => store.getState().edit(withBackground('#111111'))) // the first scene has a history of its own
    openWindow()
    const d = within(dialog())
    fireEvent.click(d.getByRole('radio', { name: 'Post 4:5' }))
    fireEvent.click(d.getByRole('radio', { name: 'Logo pop' }))
    fireEvent.change(d.getByRole('textbox'), { target: { value: 'Ending' } })
    fireEvent.click(d.getByRole('button', { name: 'Create scene' }))
    expect(screen.queryByRole('dialog', { name: 'New scene' })).toBeNull()
    const s = store.getState()
    expect(s.scenes.map((x) => x.name)).toEqual(['Scene 1', 'Ending'])
    expect(s.document).toEqual(buildTemplate('logo-pop', 'post'))
    expect(s.undoStack).toHaveLength(0)
    expect(screen.getByText('Ending', { selector: '.dm-stage__label' })).toBeTruthy() // the label above the canvas (R8.4)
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

describe('switching scenes (R8.4, R17.1)', () => {
  it('with two or more scenes, tabs above the wooden bar switch between them; the current one is marked', () => {
    const store = setup()
    expect(screen.queryByRole('navigation', { name: 'Scenes' })).toBeNull()
    act(() => {
      store.getState().addScene(buildTemplate('blank', 'reel'), 'Intro')
    })
    const tabs = () => within(screen.getByRole('navigation', { name: 'Scenes' })).getAllByRole('button')
    expect(tabs().map((t) => t.textContent)).toEqual(['1Scene 1', '2Intro'])
    expect(tabs()[1]?.getAttribute('aria-current')).toBe('true')
    fireEvent.click(tabs()[0] as HTMLElement)
    expect(store.getState().currentSceneId).toBe('scene-1')
    expect(store.getState().document.width).toBe(1920)
    expect(screen.getByText('Scene 1', { selector: '.dm-stage__label' })).toBeTruthy()
  })
})
