// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Editor } from '../../editor/Editor'
import { createFakeCtx } from '../../render/testCtx'
import editorCss from '../../editor/editor.css?raw'
import { makeSampleScene } from '../../editor/sampleScene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { EditorApp } from '../EditorApp'
import { EditorTour } from './EditorTour'
import { buildTemplate } from '../../templates/templates'
import { GUIDE_KEY } from './guideMemory'
import { newTextObject } from '../../store/objectEdits'

function memory(seen: Record<string, string> = {}) {
  const data = new Map(Object.entries(seen))
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data }
}

function tour() {
  const store = createEditorStore(makeSampleScene())
  const onDone = vi.fn()
  render(
    <EditorStoreProvider store={store}>
      <Editor>
        <EditorTour onDone={onDone} />
      </Editor>
    </EditorStoreProvider>,
  )
  return { store, onDone }
}

const title = () => document.querySelector('.dm-tour__title')?.textContent
const TITLES = ['Draw the motion', 'Add text, shapes and pictures', 'Add your product', 'Pick a feel', 'Add a pause', 'Export your video']

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('when the tips run', () => {
  it('the first time the editor opens after the intro guide; each x closes one tip and the next shows, until they are done', async () => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1440)
    const fresh = memory({ [GUIDE_KEY.intro]: '1' })
    const { unmount } = render(<EditorApp guideMemory={fresh} />)
    for (const name of TITLES) {
      await waitFor(() => expect(title()).toBe(name))
      fireEvent.click(screen.getByRole('button', { name: 'Close this tip' }))
    }
    await waitFor(() => expect(document.querySelector('.dm-tour')).toBeNull())
    expect(fresh.data.get(GUIDE_KEY.tour)).toBe('1')
    unmount()
    render(<EditorApp guideMemory={fresh} />)
    expect(document.querySelector('.dm-tour')).toBeNull()
  })

  it('not while the intro guide has not been seen', () => {
    render(<EditorApp guideMemory={memory()} />)
    expect(document.querySelector('.dm-tour')).toBeNull()
  })
})

describe('one tip at a time, Apple style (James, 3 Dec; Figma 617:13979)', () => {
  it('a title, one short line and an x: no count, no dots, no Skip or Next, no dim, no ring', () => {
    tour()
    const tip = screen.getByRole('dialog', { name: 'Draw the motion' })
    expect(tip.textContent).toContain('Drag across the scene. Your product follows the line.')
    expect(document.querySelector('.dm-tour__count, .dm-tour__dots, .dm-tour__dim, .dm-tour__ring')).toBeNull()
    expect(screen.queryByRole('button', { name: /^(Skip|Next|Done)$/ })).toBeNull()
    expect(document.querySelectorAll('.dm-tour__bubble')).toHaveLength(1)
  })

  it('the ghost says hello on the first tip only', async () => {
    const { store } = tour()
    expect(document.querySelector('.dm-tour__ghostimg')).not.toBeNull()
    const first = store.getState().document.paths[0]
    if (!first) throw new Error('sample has paths')
    act(() => store.getState().addFinishedPath({ ...first, id: 'new-path', pauses: [] }))
    expect(title()).toBe('Add text, shapes and pictures')
    expect(document.querySelector('.dm-tour__ghostimg')).toBeNull()
  })

  it('moves on by itself: a path drawn, something added, an image added, a feel picked, a pause added, Export opened', async () => {
    const { store, onDone } = tour()
    const first = store.getState().document.paths[0]
    if (!first) throw new Error('sample has paths')
    act(() => store.getState().addFinishedPath({ ...first, id: 'new-path', pauses: [] }))
    expect(title()).toBe(TITLES[1])
    act(() => {
      store.getState().addObject(newTextObject('new-path', 'new-text', store.getState().document.background))
    })
    await waitFor(() => expect(title()).toBe(TITLES[2]))
    act(() => {
      store.getState().addObject({ id: 'new-image', pathId: 'new-path', kind: 'image', imageId: 'shoe', width: 200, height: 120 })
    })
    await waitFor(() => expect(title()).toBe(TITLES[3]))
    expect(document.querySelector('[data-tour="feel"]')).not.toBeNull()
    fireEvent.click(document.querySelector('[data-tour="feel"]') as Element)
    expect(title()).toBe(TITLES[4])
    act(() => store.getState().edit((s) => ({ ...s, paths: s.paths.map((p, i) => (i === 0 ? { ...p, pauses: [...p.pauses, { at: 0.42, seconds: 1 }] } : p)) })))
    expect(title()).toBe(TITLES[5])
    fireEvent.click(document.querySelector('[data-tour="export"]') as Element)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('a blank project starts on the Draw tip and drawing moves it on; the user\'s path stays when the tips are done', async () => {
    const store = createEditorStore(buildTemplate('blank', 'reel'))
    const onDone = vi.fn()
    render(
      <EditorStoreProvider store={store}>
        <Editor>
          <EditorTour onDone={onDone} />
        </Editor>
      </EditorStoreProvider>,
    )
    expect(title()).toBe('Draw the motion')
    expect(store.getState().document.paths).toHaveLength(0)
    const sample = makeSampleScene().paths[0]
    if (!sample) throw new Error('sample has paths')
    act(() => store.getState().addFinishedPath({ ...sample, id: 'mine', pauses: [] }))
    for (const name of TITLES.slice(1)) {
      await waitFor(() => expect(title()).toBe(name))
      fireEvent.click(screen.getByRole('button', { name: 'Close this tip' }))
    }
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(store.getState().document.paths.map((p) => p.id)).toEqual(['mine'])
  })

  it('a blank project with every tip closed: the starter Arc the later tips needed goes again, so the scene is blank', async () => {
    const store = createEditorStore(buildTemplate('blank', 'reel'))
    const onDone = vi.fn()
    render(
      <EditorStoreProvider store={store}>
        <Editor>
          <EditorTour onDone={onDone} />
        </Editor>
      </EditorStoreProvider>,
    )
    for (const name of TITLES) {
      await waitFor(() => expect(title()).toBe(name))
      fireEvent.click(screen.getByRole('button', { name: 'Close this tip' }))
    }
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(store.getState().document.paths).toHaveLength(0)
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('waits behind the Export popover and comes back when it closes', async () => {
    tour()
    fireEvent.click(document.querySelector('[data-tour="export"]') as Element)
    await waitFor(() => expect(document.querySelector('.dm-tour')).toBeNull())
    fireEvent.click(document.querySelector('[data-tour="export"]') as Element)
    await waitFor(() => expect(document.querySelector('.dm-exportpop')).toBeNull())
    await waitFor(() => expect(title()).toBe('Draw the motion'))
  })

  it('the tip is not modal: focus stays where the user is, and clicks go through around it', () => {
    tour()
    expect(screen.getByRole('dialog', { name: 'Draw the motion' }).getAttribute('aria-modal')).toBe('false')
    expect(document.activeElement).toBe(document.body)
    expect(editorCss).toMatch(/\.dm-tour\s*{[^}]*pointer-events:\s*none/)
  })
})

describe('looks as in Figma (617:13979)', () => {
  const rule = (sel: string) => new RegExp(`\\${sel}\\s*{([^}]*)}`).exec(editorCss)?.[1] ?? ''
  it('300 wide (320 with the ghost), #32302E, 14 px corners; title Semi Bold 15, line 14 at 78%; a 20 px x', () => {
    expect(rule('.dm-tour__bubble')).toMatch(/width:\s*300px[\s\S]*border-radius:\s*14px[\s\S]*background:\s*#32302e/)
    expect(rule('.dm-tour__bubble--hello')).toMatch(/width:\s*320px/)
    expect(rule('.dm-tour__pointer')).toMatch(/background:\s*#32302e/)
    expect(rule('.dm-tour__title')).toMatch(/font:\s*600 15px/)
    expect(rule('.dm-tour__text')).toMatch(/font:\s*400 14px[\s\S]*rgb\(255 255 255 \/ 78%\)/)
    expect(rule('.dm-tour__close')).toMatch(/width:\s*20px[\s\S]*height:\s*20px/)
    expect(editorCss).not.toMatch(/\.dm-tour__dim\s*{/)
  })
})
