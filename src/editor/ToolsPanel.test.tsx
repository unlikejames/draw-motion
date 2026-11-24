// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import fc from 'fast-check'
import { afterEach, describe, expect, it } from 'vitest'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { withBackground } from '../store/testScene'
import { makeSampleScene } from './sampleScene'
import { ToolsPanel } from './ToolsPanel'

afterEach(cleanup)

function setup() {
  const store = createEditorStore(makeSampleScene())
  render(
    <EditorStoreProvider store={store}>
      <ToolsPanel />
    </EditorStoreProvider>,
  )
  return store
}

const tool = (name: string) => screen.getByRole('radio', { name })
const checked = () => screen.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true')

describe('ToolsPanel', () => {
  it('lists Move and Freehand (no Pen), with Move active at the start', () => {
    setup()
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Move', 'Freehand'])
    expect(checked().map((r) => r.textContent)).toEqual(['Move'])
  })

  it('marks the chosen tool, and each tool has its own colour class (white, indigo)', async () => {
    const store = setup()
    expect(tool('Move').className).toContain('dm-tool--move')
    await userEvent.click(tool('Freehand'))
    expect(store.getState().tool).toBe('freehand')
    expect(tool('Freehand').className).toContain('dm-tool--active')
    expect(tool('Freehand').className).toContain('dm-tool--freehand')
    expect(tool('Move').className).not.toContain('dm-tool--active')
    expect(screen.queryByRole('radio', { name: 'Pen' })).toBeNull()
  })

  it('has one tab stop, and the arrow keys move the choice', () => {
    const store = setup()
    expect(screen.getAllByRole('radio').filter((r) => r.getAttribute('tabindex') === '0')).toHaveLength(1)
    fireEvent.keyDown(tool('Move'), { key: 'ArrowDown' })
    expect(store.getState().tool).toBe('freehand')
    fireEvent.keyDown(tool('Freehand'), { key: 'ArrowDown' })
    expect(store.getState().tool).toBe('move')
    fireEvent.keyDown(tool('Move'), { key: 'ArrowUp' })
    expect(store.getState().tool).toBe('freehand')
  })

  it('each shape button adds that shape in the middle of the scene, on top, selected, tool Move, one undo step', async () => {
    const store = setup()
    const { width, height } = store.getState().document
    const sizes: Record<string, number> = {}
    for (const name of ['Square', 'Circle', 'Star', 'Spiral']) {
      store.getState().setTool('freehand')
      const before = store.getState()
      await userEvent.click(screen.getByRole('button', { name }))
      const s = store.getState()
      const made = s.document.paths[0]
      expect(s.document.paths.slice(1)).toEqual(before.document.paths)
      expect(s.document.objects).toEqual(before.document.objects)
      expect(s.selectedPathId).toBe(made.id)
      expect(s.tool).toBe('move')
      expect(s.undoStack).toHaveLength(before.undoStack.length + 1)
      expect(made.source).toBeTruthy()
      const xs = made.points.map((p) => p.x)
      const ys = made.points.map((p) => p.y)
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2
      expect(Math.abs(cx - width / 2)).toBeLessThan(0.05 * Math.min(width, height))
      expect(Math.abs(cy - height / 2)).toBeLessThan(0.05 * Math.min(width, height))
      sizes[name] = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
    }
    expect(sizes.Square).toBeCloseTo(0.4 * Math.min(width, height), 6)
    expect(sizes.Circle).toBeCloseTo(0.4 * Math.min(width, height), 0)
    expect(new Set(store.getState().document.paths.map((p) => p.id)).size).toBe(store.getState().document.paths.length)
  })

  it('the shape buttons have a name, a tooltip, no disabled look, and a 44px click area', () => {
    setup()
    for (const name of ['Square', 'Circle', 'Star', 'Spiral']) {
      const button = screen.getByRole('button', { name })
      expect(button.getAttribute('aria-disabled')).toBeNull()
      expect(button.getAttribute('title')).toBe(`Add a ${name.toLowerCase()} path`)
      expect(button.className).toContain('dm-hit')
    }
  })

  it('undo takes the shape away again and the selection goes back to a path that is there', async () => {
    const store = setup()
    const before = store.getState().document
    await userEvent.click(screen.getByRole('button', { name: 'Star' }))
    store.getState().undo()
    expect(store.getState().document).toBe(before)
    expect(before.paths.some((p) => p.id === store.getState().selectedPathId)).toBe(true)
  })

  it('draws nothing: choosing a tool never changes the document or the undo list', async () => {
    const store = setup()
    store.getState().edit(withBackground('#111111'))
    const { document, undoStack } = store.getState()
    await userEvent.click(tool('Freehand'))
    expect(store.getState().document).toBe(document)
    expect(store.getState().undoStack).toBe(undoStack)
  })

  it('[PBT] after any run of choices exactly one tool is active and history is unchanged', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom('Move', 'Freehand'), { minLength: 1, maxLength: 12 }), (names) => {
        const store = setup()
        const { document, undoStack, redoStack } = store.getState()
        for (const name of names) fireEvent.click(tool(name))
        expect(checked()).toHaveLength(1)
        expect(checked()[0]?.textContent).toBe(names[names.length - 1])
        expect(within(screen.getByRole('radiogroup')).getAllByRole('radio')).toHaveLength(2)
        const after = store.getState()
        expect(after.document).toBe(document)
        expect(after.undoStack).toBe(undoStack)
        expect(after.redoStack).toBe(redoStack)
        cleanup()
      }),
      { numRuns: 25 },
    )
  })
})
