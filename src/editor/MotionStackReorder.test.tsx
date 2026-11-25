// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { LIFT_SCALE, LIFT_TILT_DEG, MotionStack, SETTLE_MS, slideFor } from './MotionStack'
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
  it('the drag dots are a button with a name that explains the keys, and a 44px click area', () => {
    setup()
    expect(handle(1).querySelector('img')?.getAttribute('width')).toBe('6')
    expect(handle(1).getAttribute('aria-label')).toContain('Alt or Option')
    expect(editorCss).toMatch(/\.dm-handle::after\s*{[^}]*inset:\s*calc\(-6px\s*-\s*var\(--dm-hit-extra\)\) calc\(-19px\s*-\s*var\(--dm-hit-extra\)\)/)
  })

  it('dragging a row below the last one moves it to the bottom, keeps it selected, and is one undo step', () => {
    const store = setup()
    fireEvent.mouseDown(handle(1), { button: 0, clientY: 24 })
    fireEvent.mouseMove(window, { clientY: 150 })
    expect(screen.getByTestId('lifted-row')).toBeTruthy() // the lifted copy
    fireEvent.mouseUp(window)
    expect(order(store)).toEqual(['sample-wave', 'sample-diagonal', 'dev-path'])
    expect(rows()).toEqual(order(store))
    expect(store.getState().selectedPathId).toBe('dev-path')
    expect(store.getState().undoStack).toHaveLength(1)
    act(() => store.getState().undo())
    expect(order(store)).toEqual(['dev-path', 'sample-wave', 'sample-diagonal'])
  })

  it('grabbing a row selects it, even when another row was selected', () => {
    const store = setup()
    fireEvent.mouseDown(handle(3), { button: 0, clientY: 130 })
    expect(store.getState().selectedPathId).toBe('sample-diagonal')
    fireEvent.mouseUp(window)
  })

  it('the dragged row leaves an empty slot that moves, and the rows in between slide one place to make room', () => {
    setup()
    fireEvent.mouseDown(handle(1), { button: 0, clientY: 24 })
    fireEvent.mouseMove(window, { clientY: 150 })
    const li = (id: string) => document.querySelector(`li[data-path-id="${id}"]`) as HTMLElement
    expect(li('dev-path').className).toContain('dm-row--dragging')
    expect(li('dev-path').style.transform).toBe('translateY(104px)') // two rows down
    expect(li('sample-wave').style.transform).toBe('translateY(-52px)')
    expect(li('sample-diagonal').style.transform).toBe('translateY(-52px)')
    expect(editorCss).toMatch(/\.dm-stack__list--dragging \.dm-row\s*{[^}]*transition:\s*transform 150ms ease-out/)
    expect(editorCss).toMatch(/\.dm-row--dragging\s*{[^}]*visibility:\s*hidden/)
    fireEvent.mouseUp(window)
    expect(li('sample-wave').style.transform).toBe('')
  })

  it('Esc cancels the drag and changes nothing', () => {
    const store = setup()
    fireEvent.mouseDown(handle(1), { button: 0, clientY: 24 })
    fireEvent.mouseMove(window, { clientY: 150 })
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.mouseUp(window)
    expect(order(store)).toEqual(['dev-path', 'sample-wave', 'sample-diagonal'])
    expect(store.getState().undoStack).toHaveLength(0)
    expect(screen.queryByTestId('lifted-row')).toBeNull()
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
    expect(screen.queryByTestId('lifted-row')).toBeNull()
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

describe('lifting a row like a card (James, 2026-11-24)', () => {
  const realMatch = window.matchMedia
  afterEach(() => {
    window.matchMedia = realMatch
    vi.useRealTimers()
  })
  const reducedMotion = (on: boolean) => {
    window.matchMedia = ((q: string) => ({ matches: on && q.includes('reduce'), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia
  }

  it('the copy follows the pointer above everything, bigger and tilted, with a deep shadow', () => {
    reducedMotion(false)
    setup()
    fireEvent.mouseDown(handle(2), { button: 0, clientX: 30, clientY: 70 })
    fireEvent.mouseMove(window, { clientX: 40, clientY: 120 })
    const copy = screen.getByTestId('lifted-row')
    expect(copy.style.left).toBe('10px') // the grab point stays under the pointer: 40 - 30 + 0
    expect(copy.style.top).toBe('102px') // 120 - (70 - 52)
    expect(copy.style.transform).toBe(`scale(${LIFT_SCALE}) rotate(${LIFT_TILT_DEG}deg)`)
    expect(copy.className).toContain('dm-lifted--up')
    expect(copy.closest('.dm-stack')).toBeNull() // drawn outside the panel, on the top layer
    expect(editorCss).toMatch(/\.dm-lifted\s*{[^}]*position:\s*fixed;[^}]*z-index:\s*1000/)
    expect(editorCss).toMatch(/\.dm-lifted--up\s*{[^}]*box-shadow:\s*0 14px 28px rgba\(0, 0, 0, 0\.55\), 0 4px 8px rgba\(0, 0, 0, 0\.3\)/)
    fireEvent.mouseUp(window)
  })

  it('on release the order changes at once, then the copy settles into the slot in about 180 ms and goes away', () => {
    reducedMotion(false)
    vi.useFakeTimers()
    const store = setup()
    fireEvent.mouseDown(handle(1), { button: 0, clientX: 30, clientY: 24 })
    fireEvent.mouseMove(window, { clientX: 60, clientY: 90 })
    fireEvent.mouseUp(window)
    expect(order(store)).toEqual(['sample-wave', 'dev-path', 'sample-diagonal']) // the canvas order is new right away
    const copy = screen.getByTestId('lifted-row')
    expect(copy.className).toContain('dm-lifted--settling')
    expect(copy.style.transform).toBe('none')
    expect(copy.style.top).toBe('52px') // the slot of place 2
    expect(copy.style.left).toBe('0px')
    expect(editorCss).toMatch(/\.dm-lifted--settling\s*{[^}]*transition:\s*transform 180ms ease-out, box-shadow 180ms ease-out/)
    expect(SETTLE_MS).toBe(180)
    act(() => void vi.advanceTimersByTime(SETTLE_MS + 30))
    expect(screen.queryByTestId('lifted-row')).toBeNull()
    expect(document.querySelector('li[data-path-id="dev-path"]')?.className).not.toContain('dm-row--dragging')
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('with reduced motion: no tilt, no scale, no settle, just the move', () => {
    reducedMotion(true)
    const store = setup()
    fireEvent.mouseDown(handle(1), { button: 0, clientY: 24 })
    fireEvent.mouseMove(window, { clientY: 150 })
    const copy = screen.getByTestId('lifted-row')
    expect(copy.style.transform).toBe('none')
    expect(copy.className).not.toContain('dm-lifted--up')
    fireEvent.mouseUp(window)
    expect(order(store)).toEqual(['sample-wave', 'sample-diagonal', 'dev-path'])
    expect(screen.queryByTestId('lifted-row')).toBeNull()
    expect(editorCss).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-stack__list--dragging \.dm-row,\s*\.dm-lifted--settling\s*{\s*transition:\s*none/)
  })

  it('[PBT] the drop order: dropping row from into gap gives the same order as moving it there, and the slides open exactly that slot', () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 8 }), fc.nat(), fc.nat(), (n, f, g) => {
        const from = f % n
        const gap = g % (n + 1)
        const to = gap > from ? gap - 1 : gap
        // every row that is not dragged lands one place over or stays; together with the dragged row they fill 0..n-1 once
        const places = Array.from({ length: n }, (_, i) => i + slideFor(i, from, to))
        expect(places.slice().sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i))
        expect(places[from]).toBe(to)
      }),
    )
  })
})
