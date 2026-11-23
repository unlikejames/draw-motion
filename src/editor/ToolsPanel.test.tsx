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
  it('lists Move, Freehand and Pen, with Move active at the start', () => {
    setup()
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Move', 'Freehand', 'Pen'])
    expect(checked().map((r) => r.textContent)).toEqual(['Move'])
  })

  it('marks the chosen tool, and each tool has its own colour class (white, indigo, orange)', async () => {
    const store = setup()
    expect(tool('Move').className).toContain('dm-tool--move')
    await userEvent.click(tool('Freehand'))
    expect(store.getState().tool).toBe('freehand')
    expect(tool('Freehand').className).toContain('dm-tool--active')
    expect(tool('Freehand').className).toContain('dm-tool--freehand')
    await userEvent.click(tool('Pen'))
    expect(tool('Pen').className).toContain('dm-tool--pen')
    expect(tool('Pen').className).toContain('dm-tool--active')
    expect(tool('Move').className).not.toContain('dm-tool--active')
  })

  it('has one tab stop, and the arrow keys move the choice', () => {
    const store = setup()
    expect(screen.getAllByRole('radio').filter((r) => r.getAttribute('tabindex') === '0')).toHaveLength(1)
    fireEvent.keyDown(tool('Move'), { key: 'ArrowDown' })
    expect(store.getState().tool).toBe('freehand')
    fireEvent.keyDown(tool('Freehand'), { key: 'ArrowDown' })
    fireEvent.keyDown(tool('Pen'), { key: 'ArrowDown' })
    expect(store.getState().tool).toBe('move')
    fireEvent.keyDown(tool('Move'), { key: 'ArrowUp' })
    expect(store.getState().tool).toBe('pen')
  })

  it('shows four shape buttons that are not available yet', async () => {
    const store = setup()
    const before = store.getState().document
    for (const name of ['Square', 'Circle', 'Star', 'Spiral']) {
      const button = screen.getByRole('button', { name })
      expect(button.getAttribute('aria-disabled')).toBe('true')
      expect(button.getAttribute('title')).toContain('Coming soon')
      await userEvent.click(button)
    }
    expect(store.getState().document).toBe(before)
    expect(checked().map((r) => r.textContent)).toEqual(['Move'])
  })

  it('draws nothing: choosing a tool never changes the document or the undo list', async () => {
    const store = setup()
    store.getState().edit(withBackground('#111111'))
    const { document, undoStack } = store.getState()
    await userEvent.click(tool('Pen'))
    expect(store.getState().document).toBe(document)
    expect(store.getState().undoStack).toBe(undoStack)
  })

  it('[PBT] after any run of choices exactly one tool is active and history is unchanged', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom('Move', 'Freehand', 'Pen'), { minLength: 1, maxLength: 12 }), (names) => {
        const store = setup()
        const { document, undoStack, redoStack } = store.getState()
        for (const name of names) fireEvent.click(tool(name))
        expect(checked()).toHaveLength(1)
        expect(checked()[0]?.textContent).toBe(names[names.length - 1])
        expect(within(screen.getByRole('radiogroup')).getAllByRole('radio')).toHaveLength(3)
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
