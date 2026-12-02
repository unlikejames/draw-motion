// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../app/EditorApp'
import { createFakeCtx } from '../render/testCtx'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { MemoryStorage } from '../store/projectStorage'
import logoSvg from './assets/logo-editor.svg?raw'
import { Editor } from './Editor'
import { HOME_TIP } from './LeftPanel'
import { buildTemplate } from '../templates/templates'
import { makeSampleScene } from './sampleScene'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1440 })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('the logo in the editor (Figma 314:5615, hover 314:7530; R11.4)', () => {
  it('sits in the grey tab above the left panel, has a spoken name and the tooltip "Back to start screen"', () => {
    const onHome = vi.fn()
    render(
      <EditorStoreProvider store={createEditorStore(makeSampleScene())}>
        <Editor loadImages={() => Promise.resolve()} onHome={onHome} />
      </EditorStoreProvider>,
    )
    const button = screen.getByRole('button', { name: HOME_TIP })
    expect(HOME_TIP).toBe('Back to start screen')
    expect(button.closest('.dm-left__home')).toBeTruthy()
    expect(button.closest('.dm-left')?.querySelector('.dm-left__panel')).toBeTruthy()
    expect(document.getElementById('dm-tip-home')?.textContent).toBe('Back to start screen')
    expect(document.getElementById('dm-tip-home')?.getAttribute('role')).toBe('tooltip')
    expect(button.getAttribute('aria-describedby')).toBe('dm-tip-home')
    fireEvent.click(button)
    expect(onHome).toHaveBeenCalledTimes(1)
    // no "are you sure"
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('without a way home (the dev sample) the logo is only a picture', () => {
    render(
      <EditorStoreProvider store={createEditorStore(makeSampleScene())}>
        <Editor loadImages={() => Promise.resolve()} />
      </EditorStoreProvider>,
    )
    expect(screen.queryByRole('button', { name: HOME_TIP })).toBeNull()
    expect(screen.getByRole('img', { name: 'Draw Motion' })).toBeTruthy()
  })

  it('the logo file is the Figma export with the words as outlines and no background', () => {
    expect(logoSvg).toMatch(/viewBox="0 0 133 34"/)
    expect(logoSvg).not.toMatch(/<text|font-family|<image/)
    expect(logoSvg).not.toMatch(/fill="#1E1E1E"|fill="#404040"|fill="#565252"/)
    expect(logoSvg).toMatch(/id="DrawMotion"/)
  })

  it('goes straight back to the start screen; the work is saved and its card under Your projects brings it back', async () => {
    const storage = new MemoryStorage()
    render(<App storage={storage} />)
    fireEvent.click(await screen.findByRole('button', { name: /^Juicy burgers$/ }))
    // a change that is still waiting to be saved
    const undo = screen.getByRole('button', { name: 'Undo' })
    expect(undo.hasAttribute('disabled')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: HOME_TIP }))
    expect(await screen.findByRole('heading', { name: 'What are you making today?' })).toBeTruthy()
    expect(await screen.findByRole('button', { name: /^Juicy burgers, edited / })).toBeTruthy()
    expect(storage.project?.scenes[0]?.scene.background).toEqual(buildTemplate('winding-rise', 'reel').background)
    fireEvent.click(screen.getByRole('button', { name: /^Juicy burgers, edited / }))
    expect(await screen.findByRole('button', { name: HOME_TIP })).toBeTruthy()
  })

  it('a change made just before the logo is pressed is saved first, then the start screen opens', async () => {
    const storage = new MemoryStorage()
    const { EditorApp } = await import('../app/EditorApp')
    const order: string[] = []
    const save = storage.saveProject.bind(storage)
    storage.saveProject = async (p) => {
      order.push(`save ${JSON.stringify(p.scenes[0]?.scene.background)}`)
      await save(p)
    }
    const scene = makeSampleScene()
    render(<EditorApp initial={scene} storage={storage} onHome={() => order.push('home')} />)
    await waitFor(() => expect(storage.project).not.toBeNull())
    // the Scene card shows with nothing selected; pick a background (one undo step, saved a second later)
    fireEvent.keyDown(window, { key: 'Escape' })
    const swatch = await screen.findByRole('radio', { name: 'Gradient' })
    fireEvent.click(swatch)
    fireEvent.click(screen.getByRole('button', { name: HOME_TIP }))
    await waitFor(() => expect(order.at(-1)).toBe('home'))
    expect(order.at(-2)).toMatch(/^save \{.*"kind":"linear"/)
  })
})
