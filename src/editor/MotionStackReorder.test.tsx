// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { MotionStack } from './MotionStack'
import editorCss from './editor.css?raw'
import { makeSampleScene } from './sampleScene'

type Store = ReturnType<typeof createEditorStore>

/** jsdom has no layout, so every row is given a box: 48px high, 52px apart, starting at 0. */
const realRect = Element.prototype.getBoundingClientRect
beforeEach(() => {
  Element.prototype.getBoundingClientRect = function (this: Element) {
    if (this.tagName === 'LI' && this.hasAttribute('data-path-id')) {
      const k = Array.from(this.parentElement?.children ?? []).indexOf(this)
      return { top: k * 52, bottom: k * 52 + 48, height: 48, left: 0, right: 200, width: 200, x: 0, y: k * 52, toJSON: () => ({}) } as DOMRect
    }
    if (this.tagName === 'UL') return { top: 0, bottom: 156, height: 156, left: 0, right: 200, width: 200, x: 0, y: 0, toJSON: () => ({}) } as DOMRect
    return realRect.call(this)
  }
})
afterEach(() => {
  Element.prototype.getBoundingClientRect = realRect
  cleanup()
})

function setup() {
  const store = createEditorStore(makeSampleScene())
  render(
    <EditorStoreProvider store={store}>
      <MotionStack />
    </EditorStoreProvider>,
  )
  return store
}

const order = (store: Store) => store.getState().document.paths.map((p) => p.id)
const handle = (n: number) => screen.getByRole('button', { name: new RegExp(`^Move Path ${n} `) })
const rows = () => Array.from(document.querySelectorAll('li[data-path-id]')).map((li) => li.getAttribute('data-path-id'))

describe('drag handle', () => {
  it('the four dots are a button with a name that explains the keys, and a 44px click area', () => {
    setup()
    expect(handle(1).querySelectorAll('i')).toHaveLength(4)
    expect(handle(1).getAttribute('aria-label')).toContain('Alt or Option')
    expect(editorCss).toMatch(/\.dm-handle::after\s*{[^}]*inset:\s*calc\(-6px\s*-\s*var\(--dm-hit-extra\)\) calc\(-16px\s*-\s*var\(--dm-hit-extra\)\)/)
  })

  it('dragging a row below the last one moves it to the bottom, keeps it selected, and is one undo step', () => {
    const store = setup()
    fireEvent.mouseDown(handle(1), { button: 0, clientY: 24 })
    fireEvent.mouseMove(window, { clientY: 150 })
    expect(document.querySelector('.dm-drop-line')).not.toBeNull() // the drop indicator
    fireEvent.mouseUp(window)
    expect(order(store)).toEqual(['sample-wave', 'sample-diagonal', 'dev-path'])
    expect(rows()).toEqual(order(store))
    expect(store.getState().selectedPathId).toBe('dev-path')
    expect(store.getState().undoStack).toHaveLength(1)
    expect(document.querySelector('.dm-drop-line')).toBeNull()
    act(() => store.getState().undo())
    expect(order(store)).toEqual(['dev-path', 'sample-wave', 'sample-diagonal'])
  })

  it('grabbing a row selects it, even when another row was selected', () => {
    const store = setup()
    fireEvent.mouseDown(handle(3), { button: 0, clientY: 130 })
    expect(store.getState().selectedPathId).toBe('sample-diagonal')
    fireEvent.mouseUp(window)
  })

  it('the dragged row looks lifted while the line shows where it will land', () => {
    setup()
    fireEvent.mouseDown(handle(1), { button: 0, clientY: 24 })
    fireEvent.mouseMove(window, { clientY: 80 })
    expect(document.querySelector('li[data-path-id="dev-path"]')?.className).toContain('dm-row--dragging')
    expect(editorCss).toMatch(/\.dm-drop-line\s*{[^}]*background:\s*var\(--dm-accent\)/)
    fireEvent.mouseUp(window)
  })

  it('Esc cancels the drag and changes nothing', () => {
    const store = setup()
    fireEvent.mouseDown(handle(1), { button: 0, clientY: 24 })
    fireEvent.mouseMove(window, { clientY: 150 })
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.mouseUp(window)
    expect(order(store)).toEqual(['dev-path', 'sample-wave', 'sample-diagonal'])
    expect(store.getState().undoStack).toHaveLength(0)
    expect(document.querySelector('.dm-drop-line')).toBeNull()
  })

  it('dropping a row back where it was adds no undo step', () => {
    const store = setup()
    fireEvent.mouseDown(handle(2), { button: 0, clientY: 76 })
    fireEvent.mouseMove(window, { clientY: 70 })
    fireEvent.mouseUp(window)
    expect(order(store)).toEqual(['dev-path', 'sample-wave', 'sample-diagonal'])
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('only the left mouse button starts a drag', () => {
    setup()
    fireEvent.mouseDown(handle(1), { button: 2, clientY: 24 })
    fireEvent.mouseMove(window, { clientY: 150 })
    expect(document.querySelector('.dm-drop-line')).toBeNull()
  })
})

describe('keyboard reordering', () => {
  it('Alt + Down and Alt + Up move the row one place, keep it selected and keep the handle focused', () => {
    const store = setup()
    handle(1).focus()
    fireEvent.keyDown(handle(1), { key: 'ArrowDown', altKey: true })
    expect(order(store)).toEqual(['sample-wave', 'dev-path', 'sample-diagonal'])
    expect(store.getState().selectedPathId).toBe('dev-path')
    expect(screen.getByRole('status').textContent).toBe('Moved to place 2 of 3')
    fireEvent.keyDown(handle(2), { key: 'ArrowUp', altKey: true })
    expect(order(store)).toEqual(['dev-path', 'sample-wave', 'sample-diagonal'])
    expect(store.getState().undoStack).toHaveLength(2) // one step per move
  })

  it('does nothing at the top and bottom edges, and without Alt', () => {
    const store = setup()
    fireEvent.keyDown(handle(1), { key: 'ArrowUp', altKey: true })
    fireEvent.keyDown(handle(3), { key: 'ArrowDown', altKey: true })
    fireEvent.keyDown(handle(1), { key: 'ArrowDown' })
    expect(order(store)).toEqual(['dev-path', 'sample-wave', 'sample-diagonal'])
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('[PBT] any run of keyboard moves keeps the same rows: none repeated, none lost', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.integer({ min: 1, max: 3 }), fc.constantFrom('ArrowUp', 'ArrowDown')), { maxLength: 25 }), (moves) => {
        const store = setup()
        const start = order(store).slice().sort()
        for (const [n, key] of moves) fireEvent.keyDown(handle(n), { key, altKey: true })
        expect(order(store).slice().sort()).toEqual(start)
        expect(new Set(rows()).size).toBe(3)
        expect(rows()).toEqual(order(store))
        expect(store.getState().document.objects).toHaveLength(5)
        cleanup()
      }),
      { numRuns: 25 },
    )
  })
})
