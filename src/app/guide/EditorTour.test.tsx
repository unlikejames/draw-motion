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
import { addShapePath } from '../../editor/ToolsPanel'
import { buildTemplate } from '../../templates/templates'
import { makePath } from '../../engine/testHelpers'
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

const count = () => document.querySelector('.dm-tour__count')?.textContent

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('when the step tour runs', () => {
  it('the first time the editor opens after the intro guide; never before it, never again after', () => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1440)
    const fresh = memory({ [GUIDE_KEY.intro]: '1' })
    const { unmount } = render(<EditorApp guideMemory={fresh} />)
    expect(count()).toBe('1 of 6')
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(document.querySelector('.dm-tour')).toBeNull()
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

describe('the six steps', () => {
  it('each step spotlights its target: Draw a path, the Add buttons, Image, the first feel, Add a pause, Export', () => {
    const { onDone } = tour()
    const expected = ['draw', 'add', 'image', 'feel', 'pause', 'export']
    expected.forEach((target, i) => {
      expect(count()).toBe(`${i + 1} of 6`)
      expect(document.querySelector(`[data-tour="${target}"]`)).not.toBeNull()
      fireEvent.click(screen.getByRole('button', { name: i === 5 ? 'Done' : 'Next' }))
    })
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('moves on by itself: a path drawn, something added, an image added, a feel picked, a pause added, Export opened', async () => {
    const { store, onDone } = tour()
    const first = store.getState().document.paths[0]
    if (!first) throw new Error('sample has paths')
    act(() => store.getState().addFinishedPath({ ...first, id: 'new-path', pauses: [] }))
    expect(count()).toBe('2 of 6')
    // step 2: anything added from the top bar moves it on
    act(() => {
      store.getState().addObject(newTextObject('new-path', 'new-text', store.getState().document.background))
    })
    await waitFor(() => expect(count()).toBe('3 of 6'))
    act(() => {
      store.getState().addObject({ id: 'new-image', pathId: 'new-path', kind: 'image', imageId: 'shoe', width: 200, height: 120 })
    })
    // the tour finds the feel once the Path panel is back (it watches the page)
    await waitFor(() => expect(count()).toBe('4 of 6'))
    // step 4 points into the Path panel: the object card closes so the feels show
    expect(document.querySelector('[data-tour="feel"]')).not.toBeNull()
    fireEvent.click(document.querySelector('[data-tour="feel"]') as Element)
    expect(count()).toBe('5 of 6')
    act(() => store.getState().edit((s) => ({ ...s, paths: s.paths.map((p, i) => (i === 0 ? { ...p, pauses: [...p.pauses, { at: 0.42, seconds: 1 }] } : p)) })))
    expect(count()).toBe('6 of 6')
    fireEvent.click(document.querySelector('[data-tour="export"]') as Element)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('a brand-new blank project walks through all 6 steps: Next to the Image step adds the starter Arc, selected (James, 27 Nov)', async () => {
    const store = createEditorStore(buildTemplate('blank', 'reel'))
    expect(store.getState().document.paths).toHaveLength(0)
    const onDone = vi.fn()
    render(
      <EditorStoreProvider store={store}>
        <Editor>
          <EditorTour onDone={onDone} />
        </Editor>
      </EditorStoreProvider>,
    )
    const seen: string[] = []
    for (let i = 0; i < 6; i++) {
      await waitFor(() => expect(count()).toBe(`${i + 1} of 6`))
      seen.push(count() as string)
      const target = ['draw', 'add', 'image', 'feel', 'pause', 'export'][i] as string
      await waitFor(() => expect(document.querySelector(`[data-tour="${target}"]`)).not.toBeNull())
      if (i === 1) expect(store.getState().document.paths).toHaveLength(0) // the Add step needs no path
      if (i === 2) {
        // the starter path is the Arc preset's, in the middle of the scene, selected
        const { document: scene, selectedPathId } = store.getState()
        expect(scene.paths).toHaveLength(1)
        const viaPreset = createEditorStore(buildTemplate('blank', 'reel'))
        addShapePath(viaPreset, 'arc')
        expect(scene.paths[0]?.points).toEqual(viaPreset.getState().document.paths[0]?.points)
        expect(selectedPathId).toBe(scene.paths[0]?.id)
      }
      fireEvent.click(screen.getByRole('button', { name: i === 5 ? 'Done' : 'Next' }))
    }
    expect(seen).toEqual(['1 of 6', '2 of 6', '3 of 6', '4 of 6', '5 of 6', '6 of 6'])
    expect(onDone).toHaveBeenCalledTimes(1)
    // Done takes the starter Arc back out (James, 27 Nov): a blank project is blank again
    expect(store.getState().document.paths).toHaveLength(0)
  })

  function blankTour() {
    const store = createEditorStore(buildTemplate('blank', 'reel'))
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

  it('blank project, Next to step 3 (starter Arc), Skip: the scene is blank and white again, and undo cannot bring the Arc back', async () => {
    const { store, onDone } = blankTour()
    const white = store.getState().document.background
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(store.getState().document.paths).toHaveLength(1))
    expect(count()).toBe('3 of 6')
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(onDone).toHaveBeenCalledTimes(1)
    const s = store.getState()
    expect(s.document.paths).toHaveLength(0)
    expect(s.document.objects).toHaveLength(0)
    expect(s.document.background).toBe(white)
    expect(String(white).toUpperCase()).toMatch(/^#F{6}$|^#FFF$/)
    expect(s.undoStack).toHaveLength(0) // no step left behind
    act(() => store.getState().undo())
    expect(store.getState().document.paths).toHaveLength(0)
    expect(store.getState().selectedPathId).toBeNull()
  })

  it('the user\'s own path stays when the tour ends; only the starter Arc goes, and undo still undoes the user\'s path', async () => {
    const { store, onDone } = blankTour()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(store.getState().document.paths).toHaveLength(1))
    const starterId = store.getState().document.paths[0]?.id
    // the user draws their own path
    const mine = makePath({ id: 'mine', points: [{ x: 100, y: 100 }, { x: 500, y: 700 }] })
    act(() => store.getState().addFinishedPath(mine))
    // and finishes the tour with Done
    for (let i = 0; i < 6 && onDone.mock.calls.length === 0; i++) {
      const button = screen.queryByRole('button', { name: 'Done' }) ?? screen.queryByRole('button', { name: 'Next' })
      if (button) fireEvent.click(button)
      await new Promise((r) => setTimeout(r, 0))
    }
    expect(onDone).toHaveBeenCalledTimes(1)
    const s = store.getState()
    expect(s.document.paths.map((p) => p.id)).toEqual(['mine'])
    expect(s.undoStack.some((snap) => snap.paths.some((p) => p.id === starterId))).toBe(false)
    act(() => store.getState().undo())
    expect(store.getState().document.paths).toHaveLength(0) // one undo takes the user's path back out, as usual
  })

  it('a starter Arc the user put a picture on has become theirs: it stays', async () => {
    const { store } = blankTour()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(store.getState().document.paths).toHaveLength(1))
    const arc = store.getState().document.paths[0]?.id as string
    act(() => {
      store.getState().addObject({ id: 'pic', pathId: arc, kind: 'image', imageId: 'shoe', width: 200, height: 120 })
    })
    // adding the picture moves the tour on to step 4, which brings the Path panel back
    fireEvent.click(await screen.findByRole('button', { name: 'Skip' }))
    expect(store.getState().document.paths.map((p) => p.id)).toEqual([arc])
    expect(store.getState().document.objects.map((o) => o.id)).toEqual(['pic'])
  })

  it('waits behind the Export popover and comes back when it closes', async () => {
    tour()
    fireEvent.click(document.querySelector('[data-tour="export"]') as Element)
    await waitFor(() => expect(document.querySelector('.dm-tour')).toBeNull())
    // Export again closes the popover
    fireEvent.click(document.querySelector('[data-tour="export"]') as Element)
    await waitFor(() => expect(document.querySelector('.dm-exportpop')).toBeNull())
    await waitFor(() => expect(count()).toBe('1 of 6'))
  })

  it('the bubble is not modal: focus stays where the user is, and the dim lets clicks through', () => {
    tour()
    expect(screen.getByRole('dialog', { name: 'Draw how it moves' }).getAttribute('aria-modal')).toBe('false')
    expect(document.activeElement).toBe(document.body)
    expect(editorCss).toMatch(/\.dm-tour\s*{[^}]*pointer-events:\s*none/)
  })
})

describe('looks as in Figma (336:7334)', () => {
  const rule = (sel: string) => new RegExp(`\\${sel}\\s*{([^}]*)}`).exec(editorCss)?.[1] ?? ''
  it('dim 55%, ring 2 px #9B7BFF radius 12, bubble 300 wide #32302E radius 16, title Bold 17, text 14 at 85%', () => {
    expect(rule('.dm-tour__dim')).toMatch(/rgb\(0 0 0 \/ 55%\)/)
    expect(rule('.dm-tour__ring')).toMatch(/border:\s*2px solid #9b7bff[\s\S]*border-radius:\s*12px/)
    expect(rule('.dm-tour__bubble')).toMatch(/width:\s*300px[\s\S]*padding:\s*16px 18px 14px[\s\S]*border-radius:\s*16px[\s\S]*background:\s*#32302e/)
    expect(rule('.dm-tour__pointer')).toMatch(/background:\s*#32302e/)
    expect(rule('.dm-tour__title')).toMatch(/font:\s*700 17px/)
    expect(rule('.dm-tour__text')).toMatch(/font:\s*400 14px[\s\S]*rgb\(255 255 255 \/ 85%\)/)
    expect(rule('.dm-tour__next')).toMatch(/padding:\s*8px 14px[\s\S]*background:\s*#6b3fd8/)
  })

  it('the ghost floats 4 px, 2.5 s, ease-in-out, forever; still with reduced motion', () => {
    expect(rule('.dm-tour__ghost')).toMatch(/animation:\s*dm-tour-float 2\.5s ease-in-out infinite/)
    expect(editorCss).toMatch(/@keyframes dm-tour-float\s*{[\s\S]*?translateY\(-4px\)/)
    expect(editorCss).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-tour__ghost\s*{\s*animation:\s*none !important/)
  })
})
