// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makePath } from '../engine/testHelpers'
import type { Scene } from '../render/scene'
import { callsNamed, createFakeCtx } from '../render/testCtx'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { withBackground } from '../store/testScene'
import { Editor } from './Editor'
import { makeSampleScene } from './sampleScene'
import { keyAction } from './useKeyboard'
import { TopBar, historyTips, modKey } from './TopBar'
import { exportButtonLabel, initialTicked, sceneRowLabel, toggleAll } from './ExportPopover'
import type { KeyInfo } from './useKeyboard'

let fake = createFakeCtx()

beforeEach(() => {
  fake = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fake.ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function renderEditor(scene: Scene = makeSampleScene()) {
  const store = createEditorStore(scene)
  render(
    <EditorStoreProvider store={store}>
      <Editor loadImages={() => Promise.resolve()} />
    </EditorStoreProvider>,
  )
  return store
}

describe('top bar', () => {
  it('shows Undo, Redo, a line, Add image, Add text, Add shape, a line, Edit with AI, then Export; no scene picker (Figma 287:4718, 525:9269)', () => {
    renderEditor()
    const names = within(screen.getByRole('banner')).map((el) => el.getAttribute('aria-label') ?? el.textContent?.trim())
    expect(names).toEqual(['Undo', 'Redo', 'Save project', 'Add image', 'Add text', 'Add shape', 'Edit with AI', 'Export'])
    const bar = screen.getByRole('banner')
    const parts = Array.from(bar.children).map((el) => el.className)
    // the first child is the bar's smoothed fill (Squircle), under everything
    expect(parts).toEqual(['dm-topbar__bg', 'dm-topbar__actions', 'dm-topbar__divider', 'dm-topbar__actions', 'dm-topbar__divider', 'dm-pill dm-edit-ai dm-hit', 'dm-pill dm-export dm-hit'])
  })

  it('Undo and Redo have tooltips with their shortcuts', () => {
    renderEditor()
    // written as in Figma 338:8100 ("Undo ⌘Z"), Ctrl+Z off a Mac
    expect(historyTips('Cmd')).toEqual({ undo: '⌘Z', redo: '⇧⌘Z', save: '⌘S' })
    expect(historyTips('Ctrl')).toEqual({ undo: 'Ctrl+Z', redo: 'Shift+Ctrl+Z', save: 'Ctrl+S' })
    expect(modKey('MacIntel')).toBe('Cmd')
    expect(modKey('Win32')).toBe('Ctrl')
    for (const name of ['Undo', 'Redo']) {
      const button = screen.getByRole('button', { name })
      const tip = document.getElementById(button.getAttribute('aria-describedby') ?? '')
      expect(tip?.getAttribute('role')).toBe('tooltip')
      expect(tip?.textContent).toMatch(new RegExp(`^${name} (⇧?⌘Z|(Shift\\+)?Ctrl\\+Z)$`))
      expect(tip?.querySelector('.dm-tip__keys')).not.toBeNull()
      expect(tip?.querySelector('.dm-tip__ghost')).toBeNull()
      expect(button.getAttribute('title')).toBeNull() // no second, browser tooltip
    }
  })

  it('Undo and Redo are disabled until there is something to undo or redo', async () => {
    const store = renderEditor()
    const undo = screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement
    const redo = screen.getByRole('button', { name: 'Redo' }) as HTMLButtonElement
    expect(undo.disabled).toBe(true)
    expect(redo.disabled).toBe(true)
    act(() => store.getState().edit(withBackground('#111111')))
    expect(undo.disabled).toBe(false)
    await userEvent.click(undo)
    expect(store.getState().document.background).not.toBe('#111111')
    expect(redo.disabled).toBe(false)
    await userEvent.click(redo)
    expect(store.getState().document.background).toBe('#111111')
  })

})

describe('Export popover (Figma 287:6527)', () => {
  function threeScenes() {
    const store = renderEditor()
    act(() => {
      store.getState().addScene(makeSampleScene(), 'Sale')
      store.getState().addScene(makeSampleScene(), 'Ending')
      store.getState().renameScene('scene-1', 'Intro')
    })
    return store
  }
  const openExport = () => userEvent.click(screen.getByRole('button', { name: 'Export' }))
  const box = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement

  it('opens under the bar with only the scene being edited ticked; renamed scenes show only their own name', async () => {
    const store = threeScenes()
    act(() => store.getState().switchScene(store.getState().scenes[1]?.id ?? ''))
    const button = screen.getByRole('button', { name: 'Export' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    await openExport()
    expect(button.getAttribute('aria-expanded')).toBe('true')
    const dialog = screen.getByRole('dialog', { name: 'Export video' })
    expect(dialog.parentElement).toBe(screen.getByRole('banner'))
    const rows = Array.from(dialog.querySelectorAll('label')).map((l) => l.textContent)
    // James, 2026-11-27: "Intro", not "Scene 1 · Intro"
    expect(rows).toEqual(['All', 'Intro', 'Sale', 'Ending'])
    expect(dialog.querySelector('.dm-exportpop__line')).toBeTruthy()
    expect(['All', 'Intro', 'Sale', 'Ending'].map((n) => box(n).checked)).toEqual([false, false, true, false])
    expect(dialog.querySelectorAll('.dm-exportpop__box img')).toHaveLength(1) // the Figma tick (export-check.svg)
    expect(screen.getByRole('button', { name: 'Export 1 scene' })).toBeTruthy()
  })

  it('the button counts the ticked scenes and is off with none; All ticks or unticks every scene', async () => {
    const store = threeScenes()
    act(() => store.getState().switchScene('scene-1'))
    await openExport()
    expect(box('Intro').checked).toBe(true)
    await userEvent.click(box('Sale'))
    expect(box('All').checked).toBe(false)
    expect(screen.getByRole('button', { name: 'Export 2 scenes' })).toBeTruthy()
    await userEvent.click(box('Ending'))
    expect(box('All').checked).toBe(true)
    expect(screen.getByRole('button', { name: 'Export 3 scenes' })).toBeTruthy()
    await userEvent.click(box('All'))
    expect(box('Intro').checked).toBe(false)
    expect((screen.getByRole('button', { name: 'Export 0 scenes' }) as HTMLButtonElement).disabled).toBe(true)
    await userEvent.click(box('All'))
    expect(box('Sale').checked).toBe(true)
  })

  it('with one scene, that scene and All are ticked', async () => {
    renderEditor()
    await openExport()
    expect(box('All').checked).toBe(true)
    expect(box('Scene 1').checked).toBe(true)
    expect(screen.getByRole('button', { name: 'Export 1 scene' })).toBeTruthy()
  })

  it('the button hands over the ticked scenes in order and closes the popover', async () => {
    const store = createEditorStore(makeSampleScene())
    act(() => {
      store.getState().addScene(makeSampleScene())
    })
    const onExport = vi.fn()
    render(
      <EditorStoreProvider store={store}>
        <TopBar onExport={onExport} />
      </EditorStoreProvider>,
    )
    act(() => store.getState().switchScene(store.getState().scenes[1]?.id ?? ''))
    await openExport()
    // never renamed: "Scene 1", "Scene 2"; only the scene being edited is ticked
    expect(box('Scene 1').checked).toBe(false)
    expect(box('Scene 2').checked).toBe(true)
    await userEvent.click(box('Scene 1'))
    await userEvent.click(screen.getByRole('button', { name: 'Export 2 scenes' }))
    expect(onExport).toHaveBeenCalledWith(store.getState().scenes.map((s) => s.id))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Escape or a press outside closes it, and Escape leaves the selection alone', async () => {
    const store = threeScenes()
    act(() => store.getState().selectPath(store.getState().document.paths[0]?.id ?? null))
    const selected = store.getState().selectedPathId
    await openExport()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(store.getState().selectedPathId).toBe(selected)
    await openExport()
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('dialog')).toBeNull()
    await openExport()
    await openExport() // a second click on Export closes it too
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('labels: the scene\'s one name, and the button words', () => {
    expect(sceneRowLabel(0, 'Intro')).toBe('Intro')
    expect(sceneRowLabel(2, 'James')).toBe('James')
    expect(sceneRowLabel(1, 'Scene 2')).toBe('Scene 2')
    expect(sceneRowLabel(2, '  ')).toBe('Scene 3')
    expect([...initialTicked(['a', 'b', 'c'], 'b')]).toEqual(['b'])
    expect([...initialTicked(['a'], 'a')]).toEqual(['a'])
    expect([...initialTicked(['a', 'b'], 'gone')]).toEqual(['a'])
    expect(exportButtonLabel(1)).toBe('Export 1 scene')
    expect(exportButtonLabel(3)).toBe('Export 3 scenes')
    expect([...toggleAll(new Set(['a']), ['a', 'b'])]).toEqual(['a', 'b'])
    expect([...toggleAll(new Set(['a', 'b']), ['a', 'b'])]).toEqual([])
  })
})

describe('bottom bar', () => {
  it('has a working Create new scene button (task 14) and a Play button', () => {
    renderEditor()
    const create = screen.getByRole('button', { name: 'Create new scene' })
    expect(create.getAttribute('aria-disabled')).toBeNull()
    expect(create.getAttribute('aria-haspopup')).toBe('dialog')
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
  })

  it('Play and Pause swap, and change the playing state', async () => {
    const store = renderEditor()
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(store.getState().playing).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(store.getState().playing).toBe(true)
  })

  it('a scene that has finished and does not loop starts again from the beginning on Play', () => {
    vi.useFakeTimers()
    const scene: Scene = {
      width: 1000,
      height: 1000,
      background: '#FFFFFF',
      paths: [makePath({ id: 'p', points: [{ x: 100, y: 500 }, { x: 900, y: 500 }], feel: 'steady', motion: { speed: 100, loop: false } })],
      objects: [{ id: 'o', pathId: 'p', kind: 'shape', shape: 'circle', size: 50, fill: '#6366F1' }],
    }
    const store = renderEditor(scene)
    const lastX = () => Number(callsNamed(fake.calls, 'translate').at(-1)?.[1])
    act(() => void vi.advanceTimersByTime(2000)) // the 0.2 s trip is long over
    expect(lastX()).toBeCloseTo(900, 0)
    act(() => store.getState().setPlaying(false))
    act(() => store.getState().setPlaying(true))
    act(() => void vi.advanceTimersByTime(32))
    expect(lastX()).toBeLessThan(500)
  })
})

describe('keyboard shortcuts', () => {
  const target = (tagName: string, extra: Partial<KeyInfo['target']> = {}): KeyInfo['target'] => ({ tagName, ...extra })
  const press = (key: string, mods: Partial<KeyInfo> = {}, t = target('BODY')): KeyInfo => ({ key, metaKey: false, ctrlKey: false, shiftKey: false, target: t, ...mods })

  it('Space is not a key action here: the workspace handles it (hold = hand tool, tap = play or pause)', () => {
    expect(keyAction(press(' '))).toBeNull()
  })

  it('Cmd or Ctrl + Z undoes, with Shift it redoes', () => {
    expect(keyAction(press('z', { metaKey: true }))).toBe('undo')
    expect(keyAction(press('z', { ctrlKey: true }))).toBe('undo')
    expect(keyAction(press('Z', { metaKey: true, shiftKey: true }))).toBe('redo')
    expect(keyAction(press('y', { ctrlKey: true }))).toBe('redo')
  })

  it('[PBT] no shortcut fires while the user is typing', () => {
    fc.assert(
      fc.property(fc.constantFrom('z', 'Z', 'y'), fc.boolean(), fc.boolean(), fc.boolean(), (key, meta, ctrl, shift) => {
        for (const t of [target('INPUT', { type: 'text' }), target('INPUT', { type: 'number' }), target('TEXTAREA'), target('DIV', { isContentEditable: true })]) {
          expect(keyAction({ key, metaKey: meta, ctrlKey: ctrl, shiftKey: shift, target: t })).toBeNull()
        }
      }),
    )
  })

  it('works in the editor: Space and Cmd+Z act on the store', () => {
    const store = renderEditor()
    fireEvent.keyDown(document.body, { key: ' ' })
    fireEvent.keyUp(document.body, { key: ' ' })
    expect(store.getState().playing).toBe(false) // a tap on Space plays or pauses
    act(() => store.getState().edit(withBackground('#111111')))
    fireEvent.keyDown(document.body, { key: 'z', metaKey: true })
    expect(store.getState().undoStack).toHaveLength(0)
    fireEvent.keyDown(document.body, { key: 'z', metaKey: true, shiftKey: true })
    expect(store.getState().document.background).toBe('#111111')
  })
})

/** The buttons of a region, in page order. */
function within(region: HTMLElement): HTMLElement[] {
  return Array.from(region.querySelectorAll<HTMLElement>('button'))
}
