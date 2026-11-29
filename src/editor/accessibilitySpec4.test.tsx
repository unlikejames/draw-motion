// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StartScreen } from '../app/start/StartScreen'
import { ImageStore } from '../render/imageStore'
import { createFakeCtx } from '../render/testCtx'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { buildTemplate } from '../templates/templates'
import { Editor } from './Editor'
import { bannedWordsIn } from './words'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

/** The name a screen reader would speak (as in accessibility.test.tsx). */
function nameOf(el: Element): string {
  const label = el.getAttribute('aria-label')
  if (label) return label.trim()
  const by = el.getAttribute('aria-labelledby')
  if (by) {
    const text = by
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ')
      .trim()
    if (text) return text
  }
  const id = el.getAttribute('id')
  const forLabel = id ? document.querySelector(`label[for="${id}"]`)?.textContent : ''
  if (forLabel?.trim()) return forLabel.trim()
  const wrapping = el.closest('label')?.textContent
  if (el.tagName === 'INPUT' && wrapping?.trim()) return wrapping.trim()
  return (el.textContent ?? '').trim() || (el.getAttribute('title') ?? '').trim()
}

const CONTROLS = 'button, input, [role="button"], [role="radio"], [role="switch"], [role="slider"], [role="option"]'

/** Every control in `root` has a spoken name, is reachable by keyboard, and the words are plain (R10.2). */
function checkControls(root: ParentNode, where: string) {
  const controls = Array.from(root.querySelectorAll(CONTROLS)).filter((el) => !(el as HTMLInputElement).hidden && el.getAttribute('type') !== 'file')
  expect(controls.length, where).toBeGreaterThan(0)
  for (const el of controls) {
    expect(nameOf(el), `${where}: ${el.tagName} ${el.className}`).not.toBe('')
    const native = ['BUTTON', 'INPUT'].includes(el.tagName)
    expect(native || el.getAttribute('tabindex') !== null, `${where}: ${el.tagName} ${el.className}`).toBe(true)
  }
  const spoken = controls.map(nameOf).join(' ')
  expect(bannedWordsIn(`${(root as Element).textContent ?? ''} ${spoken}`), where).toEqual([])
}

function editorWith(scene = buildTemplate('price-tag-drop', 'reel')) {
  const store = createEditorStore(scene)
  render(
    <EditorStoreProvider store={store}>
      <Editor loadImages={() => Promise.resolve()} />
    </EditorStoreProvider>,
  )
  return store
}

describe('accessibility of the Spec 4 screens (R10.2)', () => {
  it('the start screen', () => {
    render(<StartScreen onOpen={() => undefined} images={new ImageStore()} />)
    checkControls(document.body, 'start screen')
    // the size chip's menu (Spec 5) is checked open, then its "Custom…" opens the window
    fireEvent.click(screen.getByRole('button', { name: /^Size: / }))
    checkControls(document.body, 'start screen, size menu')
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Custom size…' }))
    expect(screen.getByRole('dialog', { name: 'Custom size' }).getAttribute('aria-modal')).toBe('true')
    checkControls(document.body, 'start screen, Custom size window')
  })

  it('the Image, Shape and Text cards and the Scene card', () => {
    const store = editorWith()
    for (const id of ['tag', 'price']) {
      act(() => store.getState().selectObject(id))
      checkControls(document.body, `card of ${id}`)
    }
    act(() => store.getState().addObject({ id: 'sq', pathId: 'drop', kind: 'shape', shape: 'square', size: 100, fill: '#6366F1' }))
    checkControls(document.body, 'Shape card')
    act(() => store.getState().selectPath(null))
    checkControls(document.body, 'Scene card')
  })

  it('the Font menu and the colour picker', async () => {
    const store = editorWith()
    act(() => store.getState().selectObject('price'))
    fireEvent.click(screen.getByRole('button', { name: 'Font: Inter' }))
    await screen.findAllByRole('option')
    checkControls(screen.getByRole('dialog', { name: 'Font' }), 'Font menu')
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'More colours for text colour' }))
    checkControls(screen.getByRole('dialog', { name: 'Custom colour' }), 'colour picker')
  })

  it('the New scene window, the scene names on the canvas and the Export window', () => {
    const store = editorWith()
    fireEvent.click(screen.getByRole('button', { name: 'Create new scene' }))
    const newScene = screen.getByRole('dialog', { name: 'New scene' })
    expect(newScene.getAttribute('aria-modal')).toBe('true')
    checkControls(newScene, 'New scene window')
    fireEvent.click(within(newScene).getByRole('button', { name: 'Create scene' }))
    for (const label of document.querySelectorAll<HTMLElement>('.dm-stage__label')) checkControls(label, 'scene name')
    void store
    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    checkControls(screen.getByRole('dialog', { name: 'Export video' }), 'Export popover')
    // only the scene being edited starts ticked (James, 2026-11-27); tick All to export both
    fireEvent.click(screen.getByRole('checkbox', { name: 'All' }))
    fireEvent.click(screen.getByRole('button', { name: 'Export 2 scenes' }))
    const win = screen.getByRole('dialog', { name: 'Export 2 scenes' })
    expect(win.getAttribute('aria-modal')).toBe('true')
    checkControls(win, 'Export window')
  })
})
