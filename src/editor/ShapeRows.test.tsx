// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../render/testCtx'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { Editor } from './Editor'
import { makeSampleScene } from './sampleScene'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('shape paths in the rest of the editor', () => {
  it('a new shape gets its own row at the top of the Paths list with a drawing of its shape, selected', async () => {
    const store = createEditorStore(makeSampleScene())
    render(
      <EditorStoreProvider store={store}>
        <Editor loadImages={() => Promise.resolve()} />
      </EditorStoreProvider>,
    )
    const rowsBefore = screen.getAllByRole('button', { name: /^Path \d+$/ }).length
    await userEvent.click(screen.getByRole('button', { name: 'Circle path' }))
    const rows = screen.getAllByRole('button', { name: /^Path \d+$/ })
    expect(rows).toHaveLength(rowsBefore + 1)
    const first = rows[0].closest('li') ?? rows[0].parentElement
    if (!first) throw new Error('no row')
    expect(first.className).toContain('dm-row--selected')
    const drawing = within(first as HTMLElement).getByText((_, el) => el?.tagName.toLowerCase() === 'path' && !!el.getAttribute('d'))
    expect(drawing.getAttribute('d')?.length ?? 0).toBeGreaterThan(20)
    // its box shows at once (no editable points, James 2026-11-25), with no hint bar
    expect(screen.getByTestId('move-box')).toBeTruthy()
    expect(screen.queryAllByRole('button', { name: /^Point \d/ })).toHaveLength(0)
    expect(screen.queryByRole('note')).toBeNull()
  })
})

describe('row drawings of shapes', () => {
  it('every path keeps its proportions in the row drawing, scaled to fit the 44 x 32 thumbnail (Figma 271:2643)', async () => {
    const { previewPath, looksLikeShape, ICON_WIDTH, ICON_HEIGHT } = await import('./PathPreviewIcon')
    const { shapeForScene } = await import('./draw/shapes')
    const { flatten } = await import('./draw/bezier')
    const nums = (d: string) => d.replace(/[ML]/g, ' ').trim().split(/\s+/).map(Number)
    const box = (d: string) => {
      const n = nums(d)
      const xs = n.filter((_, k) => k % 2 === 0)
      const ys = n.filter((_, k) => k % 2 === 1)
      return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }
    }
    for (const kind of ['square', 'circle', 'star', 'spiral'] as const) {
      const c = shapeForScene(kind, { width: 1080, height: 1920 })
      const pts = flatten(c.anchors, c.closed)
      expect(looksLikeShape(pts)).toBe(true)
      const b = box(previewPath(pts))
      expect(b.h).toBeGreaterThan(0)
      expect(b.w / b.h).toBeLessThan(1.3)
      expect(b.left).toBeGreaterThanOrEqual(0)
      expect(b.right).toBeLessThanOrEqual(ICON_WIDTH)
      expect(b.top).toBeGreaterThanOrEqual(0)
      expect(b.bottom).toBeLessThanOrEqual(ICON_HEIGHT)
    }
    const wave = Array.from({ length: 30 }, (_, k) => ({ x: k * 20, y: Math.sin(k / 3) * 100 }))
    expect(looksLikeShape(wave)).toBe(false)
    expect(box(previewPath(wave)).w).toBeCloseTo(ICON_WIDTH - 6, 0)
    const b = box(previewPath(wave))
    expect(b.w / b.h).toBeCloseTo(580 / (Math.max(...wave.map((p) => p.y)) - Math.min(...wave.map((p) => p.y))), 1)
  })
})
