// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Point } from '../engine'
import { callsNamed, createFakeCtx } from '../render/testCtx'
import type { Call } from '../render/testCtx'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { Editor } from './Editor'
import editorCss from './editor.css?raw'
import { MotionStack } from './MotionStack'
import { ICON_HEIGHT, ICON_WIDTH, previewPath } from './PathPreviewIcon'
import { makeSampleScene } from './sampleScene'

let fake = createFakeCtx()
beforeEach(() => {
  fake = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fake.ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function setupStack(scene = makeSampleScene()) {
  const store = createEditorStore(scene)
  render(
    <EditorStoreProvider store={store}>
      <MotionStack />
    </EditorStoreProvider>,
  )
  return store
}

const rows = () => screen.getAllByRole('listitem')
const rowOf = (n: number) => rows()[n - 1] as HTMLElement
const eye = (n: number) => within(rowOf(n)).getByRole('button', { name: /path$/ })

describe('Paths list (Figma 271:2636)', () => {
  it('is headed "Paths" with how many (Apple look 419:12269); each row has a thumbnail, the name and the objects on it (419:12273)', () => {
    const store = setupStack()
    expect(screen.getByRole('heading', { name: 'Paths' }).textContent).toBe('Paths')
    expect(screen.getByLabelText('3 paths').textContent).toBe('3')
    expect(screen.queryByRole('heading', { name: 'Motion Stack' })).toBeNull()
    expect(rows().map((r) => r.querySelector('.dm-row__name')?.textContent)).toEqual(['Path 1', 'Path 2', 'Path 3'])
    const { objects, paths } = store.getState().document
    rows().forEach((r, i) => {
      const on = objects.filter((o) => o.pathId === paths[i]?.id)
      const line = r.querySelector('.dm-row__objects')
      if (on.length === 0) expect(line).toBeNull()
      else expect(line?.textContent?.split(', ')).toHaveLength(on.length)
    })
    expect(editorCss).toMatch(/\.dm-row__objects\s*{[^}]*color:\s*var\(--dm-panel-muted\);[^}]*font:\s*500 12px\/15px/)
    for (const r of rows()) {
      expect(r.querySelector('.dm-thumb')).not.toBeNull()
      expect(r.querySelector('.dm-tile, .dm-object')).toBeNull()
      expect(r.querySelector('[title]')).toBeNull() // no hover pop-up with the name
    }
    expect(editorCss).toMatch(/\.dm-row__name\s*{[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;[^}]*white-space:\s*nowrap/)
  })

  it('the drag dots and the eye show only on hover or keyboard focus; a hidden path keeps its closed eye', () => {
    // Apple look 419:12320: the dots take their own place (display none until hover), the eye fades in
    expect(editorCss).toMatch(/\.dm-handle\s*{[^}]*display:\s*none;/)
    expect(editorCss).toMatch(/\.dm-eye\s*{[^}]*opacity:\s*0;/)
    expect(editorCss).toMatch(/\.dm-row:hover \.dm-eye,\s*\.dm-row:has\(:focus-visible\) \.dm-eye,\s*\.dm-row--lifted \.dm-eye,\s*\.dm-row--hidden \.dm-eye\s*{\s*opacity:\s*1/)
    expect(editorCss).toMatch(/\.dm-row:hover \.dm-handle,\s*\.dm-row:has\(:focus-visible\) \.dm-handle,\s*\.dm-row--lifted \.dm-handle\s*{\s*display:\s*grid/)
  })

  it('has one row per path, in scene order, each with a select button and an eye', () => {
    setupStack()
    expect(rows().map((r) => r.getAttribute('data-path-id'))).toEqual(['dev-path', 'sample-wave', 'sample-diagonal'])
    expect(screen.getByRole('button', { name: 'Path 2' })).toBeTruthy()
    expect(eye(1).getAttribute('aria-label')).toBe('Hide path')
  })

  it('clicking a row selects its path; the selected row has the purple tint', async () => {
    const store = setupStack()
    expect(rowOf(1).className).toContain('dm-row--selected')
    await userEvent.click(screen.getByRole('button', { name: 'Path 3' }))
    expect(store.getState().selectedPathId).toBe('sample-diagonal')
    expect(rowOf(3).className).toContain('dm-row--selected')
    expect(rowOf(1).className).not.toContain('dm-row--selected')
    expect(screen.getByRole('button', { name: 'Path 3' }).getAttribute('aria-current')).toBe('true')
  })

  it('shows the empty card when there are no paths', () => {
    setupStack({ ...makeSampleScene(), paths: [], objects: [] })
    expect(screen.getByText('No paths yet')).toBeTruthy()
    expect(screen.getByText('Pick “Draw a path”, then drag across the scene. Your paths will show up here.')).toBeTruthy()
    expect(document.querySelector('.dm-empty__sticker')?.getAttribute('src')).toBeTruthy()
    expect((document.querySelector('.dm-empty') as HTMLElement).style.backgroundImage).toContain('url(')
    expect(document.querySelector('.dm-empty')?.parentElement?.className).toBe('dm-empty-wrap')
    expect(editorCss).toMatch(/\.dm-empty-wrap\s*{\s*padding-top:\s*32px/)
    expect(editorCss).toMatch(/\.dm-empty\s*{[^}]*gap:\s*8px;[^}]*width:\s*216px;[^}]*padding:\s*8px 4px 4px;[^}]*border-radius:\s*10px/)
    expect(editorCss).toMatch(/\.dm-empty__title\s*{[^}]*padding-left:\s*88px;[^}]*font:\s*700 14px\/18px/)
    expect(editorCss).toMatch(/\.dm-empty__text\s*{[^}]*padding:\s*16px 8px;[^}]*border-radius:\s*8px;[^}]*font:\s*500 14px\/16px[^}]*text-align:\s*center/)
    expect(editorCss).toMatch(/\.dm-empty__sticker\s*{[^}]*top:\s*-33px;[^}]*left:\s*10px;[^}]*width:\s*82px;[^}]*height:\s*82px/)
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })
})

describe('eye toggle', () => {
  it('flips between Hide path and Show path, with a pressed state; the thumbnail goes to 40% and its line to 15%, the name to 50%', async () => {
    const store = setupStack()
    const drawing = () => rowOf(1).querySelector('.dm-thumb') as Element
    expect(eye(1).getAttribute('aria-pressed')).toBe('false')
    expect(drawing().getAttribute('class')).not.toContain('faded')
    await userEvent.click(eye(1))
    expect(store.getState().hiddenPathIds.has('dev-path')).toBe(true)
    const hiddenEye = within(rowOf(1)).getByRole('button', { name: 'Show path' })
    expect(hiddenEye.getAttribute('aria-pressed')).toBe('true')
    expect(drawing().getAttribute('class')).toContain('dm-thumb--faded')
    expect(rowOf(1).querySelector('path')?.getAttribute('stroke-opacity')).toBe('0.15')
    expect(rowOf(1).className).toContain('dm-row--hidden')
    expect(editorCss).toMatch(/\.dm-row--hidden \.dm-row__name\s*{[^}]*opacity:\s*0\.5/)
  })

  it('swaps the open eye for the outline eye-closed picture', async () => {
    setupStack()
    const src = () => within(rowOf(2)).getByRole('button', { name: /path$/ }).querySelector('img')?.getAttribute('src')
    const open = src()
    await userEvent.click(eye(2))
    expect(src()).not.toBe(open)
    expect(src()).toContain('eye-closed')
  })

  it('has no outline or shadow on the rows or their buttons; the selected row is the violet fill only (419:12287)', () => {
    const rowRules = ['.dm-row__select', '.dm-eye', '.dm-handle']
    for (const sel of rowRules) {
      const body = new RegExp(`\\n${sel.replace('.', '\\.')}\\s*{([^}]*)}`).exec(editorCss)?.[1] ?? ''
      expect(body).not.toMatch(/outline|box-shadow/)
      expect(body).not.toMatch(/border:\s*[1-9]/)
    }
    expect(editorCss).toMatch(/\n\.dm-row\s*{[^}]*border:\s*0;/)
    expect(editorCss).toMatch(/\.dm-row--selected,\s*\.dm-row--selected:hover\s*{\s*background:\s*rgb\(107 63 216 \/ 32%\);\s*}/)
    expect(editorCss).not.toMatch(/\.dm-eye\[aria-pressed/)
  })

  it('has a 44px click area and keyboard focus only (no ring on a mouse click) in the stylesheet', () => {
    // the eye is drawn 20 x 20 as in Figma "Apple look" 419:12287, and its click area grows to 44 x 44
    expect(editorCss).toMatch(/\.dm-eye\s*{[^}]*width:\s*20px[^}]*height:\s*20px/)
    expect(editorCss).toMatch(/\.dm-eye::after\s*{[^}]*inset:\s*calc\(-12px\s*-\s*var\(--dm-hit-extra\)\)/)
    expect(editorCss).toMatch(/--dm-accent-pressed:\s*#4f46e5/i)
    expect(editorCss).toMatch(/\.dm-editor :focus-visible/)
    expect(editorCss).not.toMatch(/\.dm-editor :focus[^-]/)
  })

  it('does not select the row or change the history', async () => {
    const store = setupStack()
    await userEvent.click(eye(2))
    expect(store.getState().selectedPathId).toBe('dev-path')
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('[PBT] the rows always match the store: hidden rows say Show path, the others Hide path', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(1, 2, 3), { maxLength: 12 }), (presses) => {
        const store = setupStack()
        const ids = store.getState().document.paths.map((p) => p.id)
        for (const n of presses) act(() => store.getState().toggleHidden(ids[n - 1] as string))
        ids.forEach((id, k) => {
          const expected = store.getState().hiddenPathIds.has(id) ? 'Show path' : 'Hide path'
          expect(eye(k + 1).getAttribute('aria-label')).toBe(expected)
        })
        cleanup()
      }),
      { numRuns: 20 },
    )
  })
})

describe('hiding a layer in the editor', () => {
  const lastFrame = (calls: Call[]) => calls.slice(calls.map((c) => c[0]).lastIndexOf('setTransform'))

  it('hides the whole layer on the canvas: its line, its markers and its objects; the others stay', async () => {
    const store = createEditorStore(makeSampleScene())
    render(
      <EditorStoreProvider store={store}>
        <Editor loadImages={() => Promise.resolve()} />
      </EditorStoreProvider>,
    )
    const before = lastFrame(fake.calls)
    const objectsDrawn = (frame: Call[]) => callsNamed(frame, 'translate').length
    const onFirst = store.getState().document.objects.filter((o) => o.pathId === 'dev-path').length
    await userEvent.click(within(rowOf(1)).getByRole('button', { name: 'Hide path' }))
    const after = lastFrame(fake.calls)
    expect(callsNamed(after, 'lineTo').length).toBeLessThan(callsNamed(before, 'lineTo').length)
    expect(objectsDrawn(after)).toBe(objectsDrawn(before) - onFirst)
    expect(screen.queryByRole('button', { name: /Pause point 1 of 1 on Path 1/ })).toBeNull()
    expect(store.getState().hiddenPathIds.has('dev-path')).toBe(true)
    // showing it again brings everything back
    await userEvent.click(within(rowOf(1)).getByRole('button', { name: 'Show path' }))
    expect(objectsDrawn(lastFrame(fake.calls))).toBe(objectsDrawn(before))
  })
})

describe('previewPath', () => {
  it('draws nothing for fewer than two points', () => {
    expect(previewPath([])).toBe('')
    expect(previewPath([{ x: 1, y: 1 }])).toBe('')
  })

  it('[PBT] every coordinate stays inside the box, for any path', () => {
    const point = fc.record({ x: fc.double({ min: -5000, max: 5000, noNaN: true }), y: fc.double({ min: -5000, max: 5000, noNaN: true }) })
    fc.assert(
      fc.property(fc.array(point, { minLength: 2, maxLength: 200 }), (points: Point[]) => {
        const numbers = (previewPath(points).match(/-?\d+(\.\d+)?/g) ?? []).map(Number)
        expect(numbers.length).toBeGreaterThan(0)
        numbers.forEach((n, i) => {
          const limit = i % 2 === 0 ? ICON_WIDTH : ICON_HEIGHT
          expect(n).toBeGreaterThanOrEqual(-1e-9)
          expect(n).toBeLessThanOrEqual(limit + 1e-9)
        })
      }),
    )
  })
})
