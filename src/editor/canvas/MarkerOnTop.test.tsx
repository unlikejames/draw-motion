// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../../render/testCtx'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import editorCss from '../editor.css?raw'
import { Editor } from '../Editor'
import { makeSampleScene } from '../sampleScene'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('pause markers are on top while editing (James, 2026-11-26)', () => {
  it('the markers\' click layer comes after the canvas and the drawing layer, with nothing raised above it', () => {
    const store = createEditorStore(makeSampleScene())
    render(
      <EditorStoreProvider store={store}>
        <Editor loadImages={() => Promise.resolve()} />
      </EditorStoreProvider>,
    )
    const workspace = document.querySelector('.dm-workspace') as HTMLElement
    const kids = [...workspace.children].map((c) => c.getAttribute('class') ?? '')
    const at = (name: string) => kids.findIndex((k) => k.split(' ').includes(name))
    expect(at('dm-markers')).toBeGreaterThan(at('dm-workspace__canvas'))
    expect(at('dm-markers')).toBeGreaterThan(at('dm-drawlayer'))
    // neither the canvas nor the drawing layer is lifted above the markers
    for (const sel of ['.dm-drawlayer', '.dm-workspace__canvas']) {
      const rule = new RegExp(`\\${sel}\\s*{([^}]*)}`).exec(editorCss)?.[1] ?? ''
      expect(rule, sel).not.toMatch(/z-index/)
    }
    // a click on a marker picks the marker
    const marker = screen.getByRole('button', { name: /^Pause point 1 of 1 on Path 1/ })
    fireEvent.click(marker)
    expect(store.getState().selectedPause).toEqual({ pathId: expect.any(String), index: 0 })
  })
})
