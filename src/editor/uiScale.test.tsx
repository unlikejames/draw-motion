// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { planExport } from '../export/plan'
import { planGif } from '../export/gif'
import { createFakeCtx } from '../render/testCtx'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { makePath } from '../engine/testHelpers'
import type { Scene } from '../render/scene'
import { screenToScene, sceneToScreen, fitView } from './canvas/view'
import { Editor } from './Editor'
import editorCss from './editor.css?raw'
import { CHROME, FIT_GAP, UI_SCALE, fitInsets, fitMaxScale, hitExtra, uiScaleStyle } from './uiScale'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

/** The selectors of the CSS rule that applies the UI scale with `zoom`. */
function zoomedSelectors(): string[] {
  const rule = /([^{}]+)\{\s*zoom:\s*var\(--dm-ui-scale\);\s*\}/.exec(editorCss)
  return rule ? (rule[1].split('*/').pop() ?? '').split(',').map((s) => s.trim()) : []
}

describe('UI scale', () => {
  it('is one number, 0.9, and the editor root hands it to the CSS', () => {
    expect(UI_SCALE).toBe(0.9)
    expect(uiScaleStyle()['--dm-ui-scale']).toBe('0.9')
    const store = createEditorStore({ width: 1920, height: 1080, background: '#fff', paths: [], objects: [] })
    render(
      <EditorStoreProvider store={store}>
        <Editor loadImages={() => Promise.resolve()} />
      </EditorStoreProvider>,
    )
    const root = document.querySelector('.dm-editor') as HTMLElement
    expect(root.style.getPropertyValue('--dm-ui-scale')).toBe('0.9')
  })

  it('scales the chrome, the art and the grid, and never the workspace, canvas, pause markers or drawing layer', () => {
    const zoomed = zoomedSelectors()
    for (const part of ['.dm-left', '.dm-right', '.dm-topbar', '.dm-bottombar', '.dm-zoom', '.dm-hintbar', '.dm-toasts', '.dm-stage__label', '.dm-subtoolbar', '.dm-sky', '.dm-graveyard']) {
      expect(zoomed).toContain(part)
    }
    for (const part of ['.dm-workspace', '.dm-workspace__canvas', '.dm-markers', '.dm-drawlayer', '.dm-main', '.dm-editor']) expect(zoomed).not.toContain(part)
    expect(editorCss).toMatch(/background-size: calc\(32px \* var\(--dm-grid-z\) \* var\(--dm-ui-scale\)\)/)
  })

  it('keeps every click area at least 44px on screen: the extra room makes up for the scale', () => {
    // a 40px button with a 2px ::after on each side is 44px at scale 1; scaled, the extra room brings it back to 44
    fc.assert(
      fc.property(fc.double({ min: 0.5, max: 1, noNaN: true }), (scale) => {
        expect((44 + 2 * hitExtra(scale)) * scale).toBeCloseTo(44, 9)
      }),
    )
    expect(hitExtra(1)).toBe(0)
    expect(editorCss).toContain('--dm-target: calc(44px / var(--dm-ui-scale));')
  })

  it('Fit keeps at least 48px between the scene and the panels and bars', () => {
    const insets = fitInsets()
    expect(insets.top).toBeCloseTo((CHROME.edge + CHROME.topBarHeight) * UI_SCALE + FIT_GAP, 9)
    expect(insets.bottom).toBeGreaterThanOrEqual((CHROME.edge + CHROME.bottomBarHeight) * UI_SCALE + FIT_GAP)
    // the hint bar under the scene never runs into the sub-tool bar's tooltip (found at 1430 x 757)
    expect(insets.bottom).toBeGreaterThanOrEqual((CHROME.edge + CHROME.bottomBarHeight + CHROME.subToolStack + CHROME.hintStack) * UI_SCALE)
    expect(insets.side).toBeCloseTo((CHROME.edge + CHROME.rightColumnWidth) * UI_SCALE + FIT_GAP, 9)
    fc.assert(
      fc.property(fc.integer({ min: 1280, max: 3000 }), fc.integer({ min: 700, max: 2000 }), (w, h) => {
        const region = { left: insets.side, top: insets.top, width: w - 2 * insets.side, height: h - insets.top - insets.bottom }
        const v = fitView({ width: 1920, height: 1080 }, region, 23 * UI_SCALE, fitMaxScale())
        const left = v.x
        const right = v.x + 1920 * v.scale
        expect(left - (CHROME.edge + CHROME.leftPanelWidth) * UI_SCALE).toBeGreaterThanOrEqual(FIT_GAP - 1e-6)
        expect(w - (CHROME.edge + CHROME.rightColumnWidth) * UI_SCALE - right).toBeGreaterThanOrEqual(FIT_GAP - 1e-6)
        expect(v.y - 23 * UI_SCALE - (CHROME.edge + CHROME.topBarHeight) * UI_SCALE).toBeGreaterThanOrEqual(FIT_GAP - 1e-6)
        expect(h - (CHROME.edge + CHROME.bottomBarHeight) * UI_SCALE - (v.y + 1080 * v.scale)).toBeGreaterThanOrEqual(FIT_GAP - 1e-6)
      }),
    )
  })

  it('[PBT] pointer to scene and back is exact at every canvas zoom: the UI scale is not part of it', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.1, max: 8, noNaN: true }), fc.integer({ min: -2000, max: 2000 }), fc.integer({ min: -2000, max: 2000 }), fc.integer({ min: 0, max: 1920 }), fc.integer({ min: 0, max: 1080 }), (scale, x, y, px, py) => {
        const view = { scale, x, y }
        const back = screenToScene(view, sceneToScreen(view, { x: px, y: py }))
        expect(back.x).toBeCloseTo(px, 6)
        expect(back.y).toBeCloseTo(py, 6)
      }),
    )
  })

  it('a drawing in the scaled editor lands exactly under the pointer', () => {
    const scene: Scene = { width: 1000, height: 1000, background: '#fff', paths: [makePath({ id: 'old' })], objects: [] }
    const store = createEditorStore(scene)
    store.getState().setView({ scale: 0.5, x: 100, y: 50 })
    store.getState().setTool('freehand')
    render(
      <EditorStoreProvider store={store}>
        <Editor loadImages={() => Promise.resolve()} />
      </EditorStoreProvider>,
    )
    const layer = screen.getByTestId('draw-surface')
    fireEvent.pointerDown(layer, { button: 0, pointerId: 1, clientX: 100 + 0.5 * 200, clientY: 50 + 0.5 * 300 })
    fireEvent.pointerMove(layer, { pointerId: 1, clientX: 100 + 0.5 * 600, clientY: 50 + 0.5 * 300 })
    fireEvent.pointerUp(layer, { pointerId: 1 })
    const pts = store.getState().document.paths[0].points
    expect(pts[0]).toEqual({ x: 200, y: 300 })
    expect(pts[pts.length - 1]).toEqual({ x: 600, y: 300 })
  })

  it('the export does not know about the UI scale: video and GIF sizes are the scene size', () => {
    const scene: Scene = { width: 1080, height: 1920, background: '#fff', paths: [makePath({ id: 'p' })], objects: [] }
    expect(planExport(scene, { fps: 30, loops: 1 })).toMatchObject({ width: 1080, height: 1920 })
    expect(planGif(scene, { fps: 30, loops: 1 }).width / planGif(scene, { fps: 30, loops: 1 }).height).toBeCloseTo(1080 / 1920, 2)
  })
})
