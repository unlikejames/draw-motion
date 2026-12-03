// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../render/testCtx'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { Editor } from './Editor'
import { makeSampleScene } from './sampleScene'
import editorCss from './editor.css?raw'
const css = editorCss
import { bannedWordsIn } from './words'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function renderEditor() {
  const store = createEditorStore(makeSampleScene())
  return render(
    <EditorStoreProvider store={store}>
      <Editor loadImages={() => Promise.resolve()} />
    </EditorStoreProvider>,
  )
}

describe('Editor shell', () => {
  it('has every region of Figma frame 02', () => {
    renderEditor()
    expect(screen.getByLabelText('Tools and paths')).toBeTruthy()
    expect(screen.getByRole('banner', { name: 'Top bar' })).toBeTruthy()
    expect(screen.getByRole('main', { name: 'Scene' })).toBeTruthy()
    expect(screen.getByLabelText('Settings for the selected path')).toBeTruthy()
    expect(screen.getByRole('contentinfo', { name: 'Playback' })).toBeTruthy()
    expect(screen.getAllByText('Scene 1')).toHaveLength(1) // the label above the scene (no picker in the top bar)
  })

  it('has the dot grid behind everything, outside the scene and the canvas', () => {
    const { container } = renderEditor()
    const grid = container.querySelector('.dm-grid')
    expect(grid).not.toBeNull()
    expect(grid?.getAttribute('aria-hidden')).toBe('true')
    expect(grid?.nextElementSibling?.className).toBe('dm-sky')
    // the start page's ghosts drift between the sky and the graveyard, without the witch (James, 3 Dec)
    expect(grid?.nextElementSibling?.nextElementSibling?.className).toBe('dm-haunt')
    expect(container.querySelectorAll('.dm-haunt__ghost')).toHaveLength(4)
    expect(container.querySelector('.dm-haunt__witch')).toBeNull()
    expect(grid?.nextElementSibling?.nextElementSibling?.nextElementSibling?.className).toBe('dm-graveyard')
    expect(grid?.closest('.dm-stage')).toBeNull()
    expect(container.querySelector('canvas')?.closest('.dm-grid')).toBeNull()
  })

  it('has the night sky pinned to the top: decoration only, before every panel and bar, outside the canvas', () => {
    const { container } = renderEditor()
    const sky = container.querySelector('.dm-sky') as HTMLElement
    expect(sky).not.toBeNull()
    expect(sky.getAttribute('aria-hidden')).toBe('true')
    expect(sky.querySelector('img.dm-sky__picture')?.getAttribute('alt')).toBe('')
    expect(sky.querySelector('canvas')).toBeNull()
    for (const sel of ['.dm-left', '.dm-topbar', '.dm-right', '.dm-bottombar', '.dm-main']) {
      expect(sky.compareDocumentPosition(container.querySelector(sel) as Element) & Node.DOCUMENT_POSITION_FOLLOWING, sel).toBeTruthy()
    }
    expect(css).not.toMatch(/\.dm-sky\s*{[^}]*z-index/)
    expect(/\.dm-sky\s*{([^}]*)}/.exec(css)?.[1]).toMatch(/width:\s*100%[^}]*height:\s*280px|height:\s*280px[^}]*width:\s*100%/)
    expect(/\.dm-sky\s*{([^}]*)}/.exec(css)?.[1]).toMatch(/top:\s*0/)
    expect(/\.dm-sky\s*{([^}]*)}/.exec(css)?.[1]).toMatch(/pointer-events:\s*none/)
  })

  it('shows the graveyard as decoration only', () => {
    const { container } = renderEditor()
    const img = container.querySelector('img.dm-graveyard')
    expect(img).not.toBeNull()
    expect(img?.getAttribute('alt')).toBe('')
    expect(img?.getAttribute('aria-hidden')).toBe('true')
  })

  it('uses plain words only', () => {
    const { container } = renderEditor()
    expect(bannedWordsIn(container.textContent ?? '')).toEqual([])
  })

  it('banned-word check really finds jargon', () => {
    expect(bannedWordsIn('Set a keyframe, then ease the Bézier curve on a layer')).toEqual(['keyframe', 'Bézier', 'layer'])
  })
})

describe('Editor stylesheet', () => {
  it('uses the page and panel colours from the design rules', () => {
    expect(editorCss).toMatch(/--dm-page:\s*#404040/i)
    expect(editorCss).toMatch(/--dm-panel:\s*#1c1917/i)
    expect(editorCss).toMatch(/\.dm-editor\s*{[^}]*background:\s*var\(--dm-page\)/)
  })

  it('puts the panels at the Figma positions (10px from the edges, 240 and 320 wide)', () => {
    expect(editorCss).toMatch(/\.dm-left\s*{[^}]*left:\s*10px[^}]*width:\s*240px/)
    expect(editorCss).toMatch(/\.dm-right\s*{[^}]*right:\s*10px[^}]*width:\s*320px/)
  })

  it('only uses Inter', () => {
    const fonts = editorCss.match(/font-family:[^;]+;/g) ?? []
    for (const f of fonts) expect(f).toMatch(/Inter/)
    expect(editorCss).not.toMatch(/serif(?!\s*;)\s*[^;]*Georgia|Times|Playfair/i)
  })
})
