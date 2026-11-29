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
import presetArc from './assets/figma/preset-arc.svg'
import presetCircle from './assets/figma/preset-circle.svg'
import presetLine from './assets/figma/preset-line.svg'
import shapeSpiral from './assets/figma/shape-spiral.svg'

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
const label = (r: Element) => r.querySelector('.dm-tool__label')?.textContent
const name = (r: Element) => r.getAttribute('aria-label')

describe('ToolsPanel', () => {
  it('shows Move and Draw as one switch (Apple look 419:12227), spoken "Move" and "Draw a path", keys V and P in the tooltips; Move active at the start; no Tools heading', () => {
    setup()
    expect(screen.getAllByRole('radio').map(label)).toEqual(['Move', 'Draw'])
    expect(screen.getAllByRole('radio').map(name)).toEqual(['Move', 'Draw a path'])
    expect(screen.getAllByRole('radio').map((r) => r.parentElement?.querySelector('[role="tooltip"] kbd')?.textContent)).toEqual(['V', 'P'])
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('aria-keyshortcuts'))).toEqual(['V', 'P'])
    expect(screen.getAllByRole('radio').every((r) => r.classList.contains('dm-pill'))).toBe(true)
    expect(checked().map(name)).toEqual(['Move'])
    expect(screen.queryByRole('heading', { name: 'Tools' })).toBeNull()
    expect(screen.getByText('Preset paths')).toBeTruthy()
    expect(screen.queryByText('Or start from a ready-made path')).toBeNull()
  })

  it('marks the chosen tool, and the active one is primary purple', async () => {
    const store = setup()
    expect(tool('Move').className).toContain('dm-tool--move')
    await userEvent.click(tool('Draw a path'))
    expect(store.getState().tool).toBe('freehand')
    expect(tool('Draw a path').className).toContain('dm-tool--active')
    expect(tool('Draw a path').className).toContain('dm-tool--freehand')
    const css = (await import('./editor.css?raw')).default
    expect(css).toMatch(/\.dm-tool--active,\s*\.dm-tool--active:hover\s*{[^}]*background:\s*#6b3fd8/)
    expect(tool('Move').className).not.toContain('dm-tool--active')
    expect(screen.queryByRole('radio', { name: 'Pen' })).toBeNull()
  })

  it('has one tab stop, and the arrow keys move the choice', () => {
    const store = setup()
    expect(screen.getAllByRole('radio').filter((r) => r.getAttribute('tabindex') === '0')).toHaveLength(1)
    fireEvent.keyDown(tool('Move'), { key: 'ArrowDown' })
    expect(store.getState().tool).toBe('freehand')
    fireEvent.keyDown(tool('Draw a path'), { key: 'ArrowDown' })
    expect(store.getState().tool).toBe('move')
    fireEvent.keyDown(tool('Move'), { key: 'ArrowUp' })
    expect(store.getState().tool).toBe('freehand')
  })

  it('each preset (Line, Arc, Circle, Spiral, in that order) adds that path in the middle of the scene, on top, selected, tool Move, one undo step', async () => {
    const store = setup()
    const { width, height } = store.getState().document
    const sizes: Record<string, number> = {}
    expect(screen.getAllByRole('button', { name: / path$/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Line path', 'Arc path', 'Circle path', 'Spiral path'])
    expect(screen.queryByRole('button', { name: /Square|Star/ })).toBeNull()
    for (const name of ['Line path', 'Arc path', 'Circle path', 'Spiral path']) {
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
      sizes[name.split(' ')[0] ?? name] = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
    }
    expect(sizes.Line).toBeCloseTo(0.4 * Math.min(width, height), 6)
    expect(sizes.Arc).toBeCloseTo(0.4 * Math.min(width, height), 6)
    expect(sizes.Circle).toBeCloseTo(0.4 * Math.min(width, height), 0)
    expect(new Set(store.getState().document.paths.map((p) => p.id)).size).toBe(store.getState().document.paths.length)
  })

  it('the preset icons are the ones exported from Figma 279:21981 (thin outline line, arc and ring; the spiral)', () => {
    setup()
    const srcs = ['Line path', 'Arc path', 'Circle path', 'Spiral path'].map((name) => screen.getByRole('button', { name }).querySelector('img')?.getAttribute('src') ?? '')
    expect(srcs).toEqual([presetLine, presetArc, presetCircle, shapeSpiral])
    expect(decodeURIComponent(presetLine)).toMatch(/stroke-width=.2\.75/)
    expect(decodeURIComponent(presetCircle)).toMatch(/stroke-width=.5\.5/) // a ring (an inside stroke), not a filled dot
  })

  it('each preset tile has its name under it and no tooltip; screen readers still hear the full name (James, 27 Nov)', () => {
    setup()
    for (const [short, name] of [['Line', 'Line path'], ['Arc', 'Arc path'], ['Circle', 'Circle path'], ['Spiral', 'Spiral path']] as const) {
      const button = screen.getByRole('button', { name })
      expect(button.parentElement?.querySelector('.dm-shape__name')?.textContent).toBe(short)
      expect(button.getAttribute('aria-disabled')).toBeNull()
      expect(button.getAttribute('title')).toBeNull() // no browser tooltip either
      expect(button.getAttribute('aria-describedby')).toBeNull()
      expect(button.parentElement?.querySelector('[role="tooltip"]')).toBeNull()
    }
  })

  it('undo takes the shape away again and the selection goes back to a path that is there', async () => {
    const store = setup()
    const before = store.getState().document
    await userEvent.click(screen.getByRole('button', { name: 'Arc path' }))
    store.getState().undo()
    expect(store.getState().document).toBe(before)
    expect(before.paths.some((p) => p.id === store.getState().selectedPathId)).toBe(true)
  })

  it('draws nothing: choosing a tool never changes the document or the undo list', async () => {
    const store = setup()
    store.getState().edit(withBackground('#111111'))
    const { document, undoStack } = store.getState()
    await userEvent.click(tool('Draw a path'))
    expect(store.getState().document).toBe(document)
    expect(store.getState().undoStack).toBe(undoStack)
  })

  it('[PBT] after any run of choices exactly one tool is active and history is unchanged', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom('Move', 'Draw a path'), { minLength: 1, maxLength: 12 }), (names) => {
        const store = setup()
        const { document, undoStack, redoStack } = store.getState()
        for (const name of names) fireEvent.click(tool(name))
        expect(checked()).toHaveLength(1)
        expect(name(checked()[0] as Element)).toBe(names[names.length - 1])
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
