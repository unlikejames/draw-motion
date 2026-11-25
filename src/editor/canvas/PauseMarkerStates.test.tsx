// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makePath } from '../../engine/testHelpers'
import { MARKER_SELECTED, renderScene } from '../../render/renderScene'
import { createFakeCtx } from '../../render/testCtx'
import { ImageStore } from '../../render/imageStore'
import type { Scene } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import editorCss from '../editor.css?raw'
import { BADGE_OFFSET, MARKER_BODY_RADIUS, MARKER_HIT_RADIUS } from './PauseMarkers'
import { PreviewCanvas } from './PreviewCanvas'

// Figma "Pause point marker" 260:5790: Default, Hover (x badge), Selected (#1E1B4B, no ring), Selected + hover.

const line = makePath({ id: 'p', points: [{ x: 0, y: 500 }, { x: 1000, y: 500 }], pauses: [{ at: 0.25, seconds: 1 }, { at: 0.5, seconds: 2 }, { at: 0.75, seconds: 3 }] })
const scene: Scene = { width: 1000, height: 1000, background: '#fff', paths: [line], objects: [] }
const VIEW = { scale: 0.5, x: 100, y: 50 }

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function setup() {
  const store = createEditorStore(scene)
  store.getState().setView(VIEW)
  render(
    <EditorStoreProvider store={store}>
      <PreviewCanvas loadImages={() => Promise.resolve()} />
    </EditorStoreProvider>,
  )
  return store
}
const removeButton = (k: number) => screen.getByRole('button', { name: `Remove pause point ${k} of 3 on Path 1` })

describe('pause point marker states (260:5790)', () => {
  it('the x badge sits at the marker\'s top right, as in Figma (16px badge at 24, 0 of the 40px frame)', () => {
    setup()
    expect(BADGE_OFFSET).toEqual({ x: 32 - 20, y: 8 - 20 })
    const x = removeButton(1)
    const hit = x.querySelector('.dm-marker__x-hit') as Element
    expect(Number(hit.getAttribute('cx'))).toBe(VIEW.x + 250 * VIEW.scale + 12)
    expect(Number(hit.getAttribute('cy'))).toBe(VIEW.y + 500 * VIEW.scale - 12)
    expect(Number(hit.getAttribute('r'))).toBe(MARKER_HIT_RADIUS) // a 44px click area
    expect(x.querySelector('image')?.getAttribute('href')).toBeTruthy()
  })

  it('the x shows only on hover or keyboard focus', () => {
    expect(editorCss).toMatch(/\.dm-marker__x\s*{\s*display:\s*none;?\s*}/)
    expect(editorCss).toMatch(/\.dm-marker-wrap:hover \.dm-marker__x,\s*\.dm-marker-wrap:focus-within \.dm-marker__x\s*{\s*display:\s*inline/)
  })

  it('a click on the marker\'s disc always selects, even where the x\'s click area reaches', () => {
    const store = setup()
    const wrap = screen.getByTestId('pause-marker-p-1')
    const parts = Array.from(wrap.children).map((c) => c.getAttribute('class'))
    expect(parts).toEqual(['dm-marker', 'dm-marker__x', 'dm-marker__body']) // the disc is drawn last, on top
    const body = wrap.querySelector('.dm-marker__body') as Element
    expect(Number(body.getAttribute('r'))).toBe(MARKER_BODY_RADIUS)
    fireEvent.click(body)
    expect(store.getState().selectedPause).toEqual({ pathId: 'p', index: 1 })
    expect(store.getState().document.paths[0]?.pauses).toHaveLength(3)
  })

  it('removing another marker keeps the selection on the same marker', () => {
    const store = setup()
    act(() => store.getState().selectPause({ pathId: 'p', index: 2 }))
    fireEvent.click(removeButton(1))
    expect(store.getState().document.paths[0]?.pauses.map((q) => q.seconds)).toEqual([2, 3])
    expect(store.getState().selectedPause).toEqual({ pathId: 'p', index: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Remove pause point 1 of 2 on Path 1' }))
    expect(store.getState().selectedPause).toEqual({ pathId: 'p', index: 0 })
    expect(store.getState().undoStack).toHaveLength(2)
  })

  it('there is no selection ring any more', () => {
    const store = setup()
    act(() => store.getState().selectPause({ pathId: 'p', index: 0 }))
    expect(document.querySelector('.dm-marker__ring')).toBeNull()
    expect(editorCss).not.toMatch(/dm-marker__ring/)
  })
})

describe('the canvas draws the selected marker dark', () => {
  const fills = (selectedPause: { pathId: string; index: number } | null) => {
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, scene, 0, { scale: 1, showPaths: true, images: new ImageStore(), selectedPause })
    let fill = ''
    const atArc: string[] = []
    for (const [name, value] of calls) {
      if (name === 'set:fillStyle') fill = String(value)
      if (name === 'arc') atArc.push(fill)
    }
    // arcs: start ring, end dot, then one disc per pause point
    return atArc.slice(2)
  }

  it('Selected: the darkest primary shade #1E1B4B, the others stay indigo', () => {
    expect(MARKER_SELECTED).toBe('#1E1B4B')
    expect(fills({ pathId: 'p', index: 1 })).toEqual(['#6366F1', MARKER_SELECTED, '#6366F1'])
    expect(fills(null)).toEqual(['#6366F1', '#6366F1', '#6366F1'])
    expect(fills({ pathId: 'other', index: 1 })).toEqual(['#6366F1', '#6366F1', '#6366F1'])
  })

  it('the export never shows markers, selected or not', () => {
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, scene, 0, { scale: 1, showPaths: false, images: new ImageStore(), selectedPause: { pathId: 'p', index: 0 } })
    expect(calls.filter((c) => c[0] === 'arc')).toHaveLength(0)
  })
})
