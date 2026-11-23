// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { ALL_FEELS } from '../../engine'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { makeSampleScene } from '../sampleScene'
import { bannedWordsIn } from '../words'
import { figma } from '../figma'
import { RightPanel } from './RightPanel'

afterEach(cleanup)

function setup() {
  const store = createEditorStore(makeSampleScene())
  const view = render(
    <EditorStoreProvider store={store}>
      <RightPanel />
    </EditorStoreProvider>,
  )
  return { store, view }
}

const feelOf = (store: ReturnType<typeof createEditorStore>, id = 'dev-path') => store.getState().document.paths.find((p) => p.id === id)?.feel

describe('Feel card', () => {
  it('has the title "Feel" and four tiles in one row: Glide, Bounce, Zip, Steady', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Feel' })).toBeTruthy()
    expect(screen.getAllByRole('radio').map((r) => r.textContent?.replace(/\s+/g, ' ').trim().split(' ')[0])).toEqual(['Glide', 'Bounce', 'Zip', 'Steady'])
    expect(screen.queryByText(/Float/)).toBeNull()
  })

  it('shows no description text on the tiles, only in the tooltip and for screen readers', () => {
    setup()
    const glide = screen.getByRole('radio', { name: /Glide/ })
    expect(glide.getAttribute('title')).toBe('Eases in and out')
    const hint = document.getElementById(glide.getAttribute('aria-describedby') ?? '')
    expect(hint?.textContent).toBe('Eases in and out')
    expect(hint?.className).toContain('dm-visually-hidden')
    expect(screen.queryByText('How it moves along the path')).toBeNull()
  })

  it('marks the path\'s feel, and choosing a tile sets it (all four)', async () => {
    const { store } = setup()
    expect(screen.getByRole('radio', { name: /Glide/ }).getAttribute('aria-checked')).toBe('true')
    for (const [name, feel] of [['Bounce', 'bounce'], ['Zip', 'zip'], ['Steady', 'steady'], ['Glide', 'glide']] as const) {
      await userEvent.click(screen.getByRole('radio', { name: new RegExp(name) }))
      expect(feelOf(store)).toBe(feel)
      expect(screen.getByRole('radio', { name: new RegExp(name) }).getAttribute('aria-checked')).toBe('true')
      expect(screen.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true')).toHaveLength(1)
    }
  })

  it('each choice is one undo step, and arrow keys move the choice', () => {
    const { store } = setup()
    fireEvent.click(screen.getByRole('radio', { name: /Zip/ }))
    expect(store.getState().undoStack).toHaveLength(1)
    fireEvent.keyDown(screen.getByRole('radio', { name: /Zip/ }), { key: 'ArrowRight' })
    expect(feelOf(store)).toBe('steady')
    fireEvent.keyDown(screen.getByRole('radio', { name: /Steady/ }), { key: 'ArrowRight' })
    expect(feelOf(store)).toBe('glide')
  })

  it('follows the selected path', () => {
    const { store } = setup()
    act(() => store.getState().selectPath('sample-diagonal'))
    expect(screen.getByRole('radio', { name: /Zip/ }).getAttribute('aria-checked')).toBe('true')
  })

  it('is replaced by nothing while a pause point is selected (the Pause point card takes its place)', () => {
    const { store } = setup()
    act(() => store.getState().selectPause({ pathId: 'dev-path', index: 0 }))
    expect(screen.queryByRole('radiogroup')).toBeNull()
    act(() => store.getState().selectPause(null))
    expect(screen.getByRole('radiogroup')).toBeTruthy()
  })

  it('uses plain words', () => {
    const { view } = setup()
    expect(bannedWordsIn(view.container.textContent ?? '')).toEqual([])
  })
})

describe('feel curves', () => {
  it('every tile shows the picture exported from Figma for its feel, at the Figma size', () => {
    setup()
    for (const feel of ALL_FEELS) {
      const img = screen.getByRole('radio', { name: new RegExp(feel, 'i') }).querySelector('img')
      expect(img?.getAttribute('src')).toBe(figma.feel[feel])
      expect(img?.getAttribute('width')).toBe('30.8')
      expect(img?.getAttribute('height')).toBe('24.2')
    }
  })
})
