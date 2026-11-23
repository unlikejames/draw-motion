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
  it('shows Undo, Redo, Export and Scene 1, in that order', () => {
    renderEditor()
    const names = within(screen.getByRole('banner')).map((el) => el.getAttribute('aria-label') ?? el.textContent?.trim())
    expect(names).toEqual(['Undo', 'Redo', 'Export', 'Scene 1'])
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

  it('Export and the scene picker are shown, say "Coming soon" and do nothing', async () => {
    const store = renderEditor()
    const before = store.getState()
    for (const name of ['Export', 'Scene 1']) {
      const button = screen.getByRole('button', { name })
      expect(button.getAttribute('aria-disabled')).toBe('true')
      expect(button.getAttribute('title')).toBe('Coming soon')
      await userEvent.click(button)
    }
    expect(store.getState().document).toBe(before.document)
  })
})

describe('bottom bar', () => {
  it('has a disabled Create new scene button and a Play button', () => {
    renderEditor()
    const create = screen.getByRole('button', { name: 'Create new scene' })
    expect(create.getAttribute('aria-disabled')).toBe('true')
    expect(create.getAttribute('title')).toBe('Coming soon')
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

  it('Space plays or pauses when nothing else uses the key', () => {
    expect(keyAction(press(' '))).toBe('play')
  })

  it('Space is left alone on a button, a switch and a slider', () => {
    expect(keyAction(press(' ', {}, target('BUTTON')))).toBeNull()
    expect(keyAction(press(' ', {}, target('DIV', { getAttribute: () => 'switch' })))).toBeNull()
    expect(keyAction(press(' ', {}, target('INPUT', { type: 'range' })))).toBeNull()
  })

  it('Cmd or Ctrl + Z undoes, with Shift it redoes', () => {
    expect(keyAction(press('z', { metaKey: true }))).toBe('undo')
    expect(keyAction(press('z', { ctrlKey: true }))).toBe('undo')
    expect(keyAction(press('Z', { metaKey: true, shiftKey: true }))).toBe('redo')
    expect(keyAction(press('y', { ctrlKey: true }))).toBe('redo')
  })

  it('[PBT] no shortcut fires while the user is typing', () => {
    fc.assert(
      fc.property(fc.constantFrom(' ', 'z', 'Z', 'y'), fc.boolean(), fc.boolean(), fc.boolean(), (key, meta, ctrl, shift) => {
        for (const t of [target('INPUT', { type: 'text' }), target('INPUT', { type: 'number' }), target('TEXTAREA'), target('DIV', { isContentEditable: true })]) {
          expect(keyAction({ key, metaKey: meta, ctrlKey: ctrl, shiftKey: shift, target: t })).toBeNull()
        }
      }),
    )
  })

  it('works in the editor: Space and Cmd+Z act on the store', () => {
    const store = renderEditor()
    fireEvent.keyDown(document.body, { key: ' ' })
    expect(store.getState().playing).toBe(false)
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
