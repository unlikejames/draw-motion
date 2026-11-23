// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, describe, expect, it } from 'vitest'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { makeSampleScene } from '../sampleScene'
import { RightPanel } from './RightPanel'

afterEach(cleanup)

function setup() {
  const store = createEditorStore(makeSampleScene())
  render(
    <EditorStoreProvider store={store}>
      <RightPanel />
    </EditorStoreProvider>,
  )
  return store
}

const spacing = () => screen.getByRole('slider', { name: 'Spacing' }) as HTMLInputElement
const pathOf = (store: ReturnType<typeof createEditorStore>, id: string) => store.getState().document.paths.find((p) => p.id === id)

describe('Path card', () => {
  /** The tiles in the tray, in order: the add tiles are buttons named Image and Shape; objects are tiles with a label. */
  const tiles = () =>
    within(screen.getByRole('list', { name: /Add Motion Object/ }))
      .getAllByRole('listitem')
      .map((li) => li.getAttribute('aria-label') ?? li.textContent?.trim())

  it('puts the Image and Shape add tiles first, then the objects in train order (Figma 36:1627)', () => {
    setup()
    expect(tiles()).toEqual(['Image', 'Shape', 'Photo', 'Star', 'SALE'])
    expect(screen.getByRole('button', { name: /^Image$/ }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByRole('button', { name: /^Shape$/ }).getAttribute('aria-disabled')).toBe('true')
  })

  it('has the header Path with "Show line" and a switch on the right', () => {
    setup()
    const header = screen.getByRole('heading', { name: 'Path' }).parentElement as HTMLElement
    expect(within(header).getByText('Show line')).toBeTruthy()
    expect(within(header).getByRole('switch', { name: 'Show line' }).getAttribute('aria-checked')).toBe('true')
    expect(header.className).toContain('dm-card__header')
  })

  it('shows the remove marks as not available yet', () => {
    const store = setup()
    const marks = screen.getAllByRole('button', { name: /^Remove / })
    expect(marks).toHaveLength(3)
    for (const mark of marks) {
      expect(mark.getAttribute('aria-disabled')).toBe('true')
      expect(mark.getAttribute('title')).toBe('Coming soon')
      fireEvent.click(mark)
    }
    expect(store.getState().document.objects).toHaveLength(5)
  })

  it('follows the selected path', () => {
    const store = setup()
    act(() => store.getState().selectPath('sample-wave'))
    expect(tiles()).toEqual(['Image', 'Shape', 'Circle'])
  })

  it('has a Spacing slider with a name and a spoken value, and no number on screen', () => {
    setup()
    expect(spacing().getAttribute('aria-valuetext')).toBe('12 percent')
    expect(screen.queryByText('12 percent')).toBeNull()
  })

  it('moving the slider sets the path\'s spacing', () => {
    const store = setup()
    fireEvent.change(spacing(), { target: { value: '60' } })
    expect(pathOf(store, 'dev-path')?.motion.spacing).toBe(60)
    expect(pathOf(store, 'sample-wave')?.motion.spacing).toBe(0)
  })

  it('one drag is one undo step', () => {
    const store = setup()
    fireEvent.pointerDown(spacing())
    for (const v of ['20', '35', '50', '71']) fireEvent.change(spacing(), { target: { value: v } })
    fireEvent.pointerUp(spacing())
    expect(store.getState().undoStack).toHaveLength(1)
    store.getState().undo()
    expect(pathOf(store, 'dev-path')?.motion.spacing).toBe(12)
  })

  it('keyboard changes also end as one step', () => {
    const store = setup()
    fireEvent.keyDown(spacing(), { key: 'ArrowRight' })
    fireEvent.change(spacing(), { target: { value: '13' } })
    fireEvent.change(spacing(), { target: { value: '14' } })
    fireEvent.keyUp(spacing(), { key: 'ArrowRight' })
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('shows no Path card when no path is selected', () => {
    const store = setup()
    act(() => store.getState().selectPath(null))
    expect(screen.queryByRole('slider', { name: 'Spacing' })).toBeNull()
    expect(screen.getByText('Pick a path to change how it moves.')).toBeTruthy()
  })

  it('[PBT] any slider position is stored as it is, within 0-100', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100 }), (v) => {
        const store = setup()
        fireEvent.change(spacing(), { target: { value: String(v) } })
        const stored = pathOf(store, 'dev-path')?.motion.spacing ?? -1
        expect(stored).toBe(v)
        expect(stored >= 0 && stored <= 100).toBe(true)
        cleanup()
      }),
      { numRuns: 25 },
    )
  })
})

describe('Show line switch', () => {
  const lineOf = (store: ReturnType<typeof createEditorStore>, id = 'dev-path') => store.getState().document.paths.find((p) => p.id === id)?.showLine

  it("is on by default, turns the path's line off and on again, and each press is one undo step", () => {
    const store = setup()
    const sw = screen.getByRole('switch', { name: 'Show line' })
    fireEvent.click(sw)
    expect(lineOf(store)).toBe(false)
    expect(screen.getByRole('switch', { name: 'Show line' }).getAttribute('aria-checked')).toBe('false')
    fireEvent.click(screen.getByRole('switch', { name: 'Show line' }))
    expect(lineOf(store)).toBeUndefined() // on again: the field is removed
    expect(store.getState().undoStack).toHaveLength(2)
    act(() => store.getState().undo())
    expect(lineOf(store)).toBe(false)
  })

  it('only changes the selected path, and follows the selection', () => {
    const store = setup()
    fireEvent.click(screen.getByRole('switch', { name: 'Show line' }))
    expect(lineOf(store, 'sample-wave')).toBeUndefined()
    act(() => store.getState().selectPath('sample-wave'))
    expect(screen.getByRole('switch', { name: 'Show line' }).getAttribute('aria-checked')).toBe('true')
  })

  it('shows the plain-words tooltip', () => {
    setup()
    const sw = screen.getByRole('switch', { name: 'Show line' })
    expect(sw.getAttribute('title')).toBe("Hide this path's line while you edit. It never appears in your video.")
    expect(document.getElementById(sw.getAttribute('aria-describedby') ?? '')?.textContent).toBe(sw.getAttribute('title'))
  })

  it('does not hide the Motion Stack layer or change what the stack shows', () => {
    const store = setup()
    fireEvent.click(screen.getByRole('switch', { name: 'Show line' }))
    expect(store.getState().hiddenPathIds.size).toBe(0)
  })
})
