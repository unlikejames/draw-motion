// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, describe, expect, it } from 'vitest'
import { makePath } from '../../engine/testHelpers'
import { SCENE_GRADIENTS } from '../../render/fill'
import type { Scene } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { MAX_SCENE_SIDE, MIN_SCENE_SIDE, setBackground, setSceneSize } from '../../store/documentEdits'
import { createEditorStore } from '../../store/editorStore'
import editorCss from '../editor.css?raw'
import { RightPanel } from './RightPanel'

afterEach(cleanup)

const path = makePath({ id: 'a', points: [{ x: 10, y: 20 }, { x: 300, y: 400 }] })
const base: Scene = { width: 1080, height: 1920, background: '#FFFFFF', paths: [path], objects: [] }

function setup(scene: Scene = base) {
  const store = createEditorStore(scene)
  store.getState().selectPath(null)
  render(
    <EditorStoreProvider store={store}>
      <RightPanel />
    </EditorStoreProvider>,
  )
  return store
}
const width = () => screen.getByLabelText('Width') as HTMLInputElement
const height = () => screen.getByLabelText('Height') as HTMLInputElement
const rule = (sel: string) => new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*{([^}]*)}`).exec(editorCss)?.[1] ?? ''

describe('Scene card (Figma 01, 36:1576)', () => {
  it('shows with nothing selected: Width, Height, px, the solid swatches with Custom colour, and the 7 gradients', () => {
    setup()
    expect(screen.getByRole('heading', { level: 2, name: 'Scene' })).toBeTruthy()
    expect(width().value).toBe('1080')
    expect(height().value).toBe('1920')
    expect(screen.getByLabelText('Pixels').textContent).toBe('px')
    const solids = within(screen.getByRole('radiogroup', { name: 'Color' })).getAllByRole('radio')
    expect(solids.map((r) => r.getAttribute('aria-label'))).toEqual(['White', 'Black', 'Blue', 'Golden Yellow', 'Pink', 'Green', 'Custom colour'])
    expect(screen.getByRole('radio', { name: 'White' }).getAttribute('aria-checked')).toBe('true')
    const gradients = within(screen.getByRole('radiogroup', { name: 'Gradients' })).getAllByRole('radio')
    expect(gradients).toHaveLength(7)
    expect((gradients[0]?.querySelector('.dm-swatch__fill') as HTMLElement).style.background).toContain('linear-gradient(135deg')
    expect(screen.queryByText('Pick a path to change how it moves.')).toBeNull()
  })

  it('Width and Height resize the scene on Enter or leaving the field; paths keep their place; the canvas fits again', () => {
    const store = setup()
    act(() => store.getState().setView({ scale: 2, x: 5, y: 5 }))
    fireEvent.change(width(), { target: { value: '1920' } })
    fireEvent.keyDown(width(), { key: 'Enter' })
    expect(store.getState().document).toMatchObject({ width: 1920, height: 1920 })
    expect(store.getState().document.paths[0]).toBe(path)
    expect(store.getState().view).toBeNull()
    fireEvent.change(height(), { target: { value: '99999' } })
    fireEvent.blur(height())
    expect(store.getState().document.height).toBe(MAX_SCENE_SIDE)
    fireEvent.change(height(), { target: { value: 'tall' } })
    fireEvent.blur(height())
    expect(store.getState().document.height).toBe(MAX_SCENE_SIDE)
    fireEvent.keyDown(width(), { key: 'ArrowDown', shiftKey: true })
    expect(store.getState().document.width).toBe(1910)
    expect(store.getState().undoStack).toHaveLength(3)
  })

  it('a swatch or a gradient sets the background, one undo step each; the chosen one has the ring', () => {
    const store = setup()
    fireEvent.click(screen.getByRole('radio', { name: 'Green' }))
    expect(store.getState().document.background).toBe('#22C55E')
    fireEvent.click(screen.getByRole('radio', { name: 'Gradient 3' }))
    expect(store.getState().document.background).toEqual(SCENE_GRADIENTS[2])
    expect(screen.getByRole('radio', { name: 'Gradient 3' }).getAttribute('aria-checked')).toBe('true')
    // a gradient is not a plain colour: no solid swatch and not Custom colour shows the ring
    for (const r of within(screen.getByRole('radiogroup', { name: 'Color' })).getAllByRole('radio')) expect(r.getAttribute('aria-checked')).toBe('false')
    expect(store.getState().undoStack).toHaveLength(2)
    act(() => store.getState().undo())
    expect(store.getState().document.background).toBe('#22C55E')
  })

  it('Custom colour sets a plain background, the whole pick one undo step', () => {
    const store = setup()
    fireEvent.click(screen.getByRole('radio', { name: 'Custom colour' }))
    const hex = screen.getByLabelText('Hex colour')
    fireEvent.change(hex, { target: { value: '#0EA5E9' } })
    fireEvent.keyDown(hex, { key: 'Enter' })
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(store.getState().document.background).toBe('#0EA5E9')
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('property: any size is kept in 16-4096, whole numbers', () => {
    fc.assert(
      fc.property(fc.double({ noNaN: false }), fc.double({ noNaN: false }), (w, h) => {
        const s = setSceneSize(w, h)(base)
        return [s.width, s.height].every((n) => Number.isInteger(n) && n >= MIN_SCENE_SIDE && n <= MAX_SCENE_SIDE)
      }),
    )
    expect(setSceneSize(1080, 1920)(base)).toBe(base)
    expect(setBackground('#ffffff')(base)).toBe(base)
  })

  it('has the Figma sizes', () => {
    const card = rule('.dm-scenecard')
    expect(card).toMatch(/border-radius:\s*20px/)
    expect(card).toMatch(/padding:\s*12px/)
    expect(card).toMatch(/gap:\s*8px/)
    expect(rule('.dm-scenecard__size')).toMatch(/gap:\s*12px/)
    const input = rule('.dm-scenecard__input')
    expect(input).toMatch(/width:\s*116px/)
    expect(input).toMatch(/height:\s*40px/)
    expect(input).toMatch(/border-radius:\s*10px/)
    const unit = rule('.dm-scenecard__unit')
    expect(unit).toMatch(/width:\s*40px/)
    expect(unit).toMatch(/border:\s*1px solid #d6d3d1/)
  })
})
