// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makePath } from '../../engine/testHelpers'
import { renderScene } from '../../render/renderScene'
import { ImageStore } from '../../render/imageStore'
import type { Scene } from '../../render/scene'
import { createFakeCtx } from '../../render/testCtx'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { luminance, selectionInk } from '../colour'
import editorCss from '../editor.css?raw'
import { PreviewCanvas } from './PreviewCanvas'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('selection box colour by the scene background (James, 2026-11-27)', () => {
  it('white on dark backgrounds, black on light ones; a gradient counts by its two colours', () => {
    for (const dark of ['#000000', '#1C1917', '#404040', '#1E1B4B', '#6200E1']) expect(selectionInk(dark)).toBe('white')
    for (const light of ['#FFFFFF', '#EFE9E1', '#F97316', '#FBBF24', '#A8A29E']) expect(selectionInk(light)).toBe('black')
    expect(selectionInk({ from: '#000000', to: '#1C1917' })).toBe('white')
    expect(selectionInk({ from: '#FFFFFF', to: '#EFE9E1' })).toBe('black')
    expect(luminance('#FFFFFF')).toBeCloseTo(1)
    expect(luminance('#000000')).toBe(0)
  })

  it('[PBT] the ink is always the one with more contrast against the background', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffff }), (n) => {
        const hex = `#${n.toString(16).padStart(6, '0')}`
        const l = luminance(hex)
        const white = 1.05 / (l + 0.05)
        const black = (l + 0.05) / 0.05
        expect(selectionInk(hex)).toBe(white > black ? 'white' : 'black')
      }),
    )
  })

  const scene = (background: string): Scene => ({
    width: 1000,
    height: 1000,
    background,
    paths: [makePath({ id: 'p', points: [{ x: 100, y: 100 }, { x: 900, y: 600 }] })],
    objects: [],
  })
  function setup(background: string) {
    const store = createEditorStore(scene(background))
    store.getState().setView({ scale: 0.5, x: 100, y: 50 })
    act(() => store.getState().selectPath('p'))
    render(
      <EditorStoreProvider store={store}>
        <PreviewCanvas loadImages={() => Promise.resolve()} />
      </EditorStoreProvider>,
    )
    return store
  }
  const marks = () => screen.getByTestId('move-box').closest('svg') as SVGSVGElement

  it('the box on the canvas follows the background, and switches straight away when it changes', () => {
    const store = setup('#EFE9E1')
    expect(marks().classList.contains('dm-editmarks--on-dark')).toBe(false)
    act(() => store.getState().edit((s) => ({ ...s, background: '#1C1917' })))
    expect(marks().classList.contains('dm-editmarks--on-dark')).toBe(true)
    act(() => store.getState().edit((s) => ({ ...s, background: '#FFFFFF' })))
    expect(marks().classList.contains('dm-editmarks--on-dark')).toBe(false)
  })

  it('the dashed path line turns white at once when the background becomes the purple, and back again', async () => {
    const fake = createFakeCtx()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fake.ctx as unknown as CanvasRenderingContext2D)
    const store = setup('#EFE9E1')
    const lineColour = async () => {
      await new Promise((r) => setTimeout(r, 30))
      const dash = fake.calls.map((c) => (c[0] === 'setLineDash' && (c[1] as number[]).length === 2 ? 1 : 0)).lastIndexOf(1)
      return [...fake.calls.slice(0, dash)].reverse().find((c) => c[0] === 'set:strokeStyle')?.[1]
    }
    expect(await lineColour()).toBe('#6366F1')
    act(() => store.getState().edit((s) => ({ ...s, background: '#6366F1' })))
    expect(await lineColour()).toBe('#FFFFFF')
    act(() => store.getState().edit((s) => ({ ...s, background: '#FFFFFF' })))
    expect(await lineColour()).toBe('#6366F1')
  })

  it('the selected path\'s line comes on top of its objects; clicked away, it goes back under (James, 2026-11-27)', async () => {
    const fake = createFakeCtx()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fake.ctx as unknown as CanvasRenderingContext2D)
    const store = createEditorStore({ ...scene('#EFE9E1'), objects: [{ id: 'o', pathId: 'p', kind: 'shape', shape: 'square', size: 80, fill: '#F97316' }] })
    store.getState().setView({ scale: 0.5, x: 100, y: 50 })
    render(
      <EditorStoreProvider store={store}>
        <PreviewCanvas loadImages={() => Promise.resolve()} />
      </EditorStoreProvider>,
    )
    // in the last frame: is the dashed line drawn after the object (on top)?
    const lineOnTop = async () => {
      await new Promise((r) => setTimeout(r, 30))
      const frame = fake.calls.slice(fake.calls.map((c) => c[0]).lastIndexOf('clearRect'))
      const dash = frame.findIndex((c) => c[0] === 'setLineDash' && (c[1] as number[]).length === 2)
      const object = frame.findIndex((c) => c[0] === 'set:fillStyle' && c[1] === '#F97316')
      expect(dash).toBeGreaterThan(-1)
      expect(object).toBeGreaterThan(-1)
      return dash > object
    }
    act(() => store.getState().selectPath(null))
    expect(await lineOnTop()).toBe(false)
    act(() => store.getState().selectPath('p'))
    expect(await lineOnTop()).toBe(true)
    act(() => store.getState().selectPath(null))
    expect(await lineOnTop()).toBe(false)
  })

  it('white is only the colour: line and handles, same sizes; the export never draws the box', () => {
    expect(editorCss).toMatch(/\.dm-editmarks--on-dark \.dm-box\s*{\s*stroke:\s*#ffffff;\s*}/)
    expect(editorCss).toMatch(/\.dm-editmarks--on-dark \.dm-box__corner\s*{\s*fill:\s*#ffffff;\s*}/)
    setup('#000000')
    const corners = marks().querySelectorAll('.dm-box__corner')
    expect(corners).toHaveLength(4)
    for (const c of corners) expect(c.getAttribute('width')).toBe('6')
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, scene('#000000'), 0, { scale: 1, showPaths: false, images: new ImageStore() })
    expect(calls.some((c) => c[0] === 'set:strokeStyle' && String(c[1]).toUpperCase() === '#FFFFFF')).toBe(false)
  })
})
