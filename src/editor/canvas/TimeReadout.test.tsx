// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import fc from 'fast-check'
import { readFileSync, readdirSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sceneLapMs } from '../../export/plan'
import { createFakeCtx } from '../../render/testCtx'
import { EditorStoreProvider } from '../../store/StoreContext'
import { setSpeed } from '../../store/documentEdits'
import { createEditorStore } from '../../store/editorStore'
import { buildTemplate } from '../../templates/templates'
import editorCss from '../editor.css?raw'
import { Editor } from '../Editor'
import { clock, readoutTime, sceneLengthMs } from './timeReadout'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const once = buildTemplate('product-reveal', 'reel') // 3 s, plays once
const loops = buildTemplate('price-tag-drop', 'reel') // 2 s and a 0.6 s stop, loops

describe('time readout maths (Figma 317:9603)', () => {
  it('shows minutes and seconds', () => {
    expect(clock(0)).toBe('00:00')
    expect(clock(3400)).toBe('00:03')
    expect(clock(7600)).toBe('00:08')
    expect(clock(75_000)).toBe('01:15')
    expect(clock(-5)).toBe('00:00')
  })

  it('the length is the longest path with speed, feel and pauses; a hidden path is left out', () => {
    expect(sceneLengthMs(once)).toBe(sceneLapMs(once))
    expect(clock(sceneLengthMs(loops))).toBe(clock(sceneLapMs(loops)))
    expect(sceneLengthMs(loops, new Set([loops.paths[0]?.id ?? '']))).toBe(0)
  })

  it('[PBT] the time on show is never past the length; a scene that plays once stops at its end, a looping one starts again', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 120_000 }), (t) => {
        const a = readoutTime(once, t)
        const b = readoutTime(loops, t)
        expect(a).toBeLessThanOrEqual(sceneLapMs(once))
        expect(b).toBeLessThan(sceneLapMs(loops))
        if (t >= sceneLapMs(once)) expect(a).toBe(sceneLapMs(once))
      }),
    )
  })
})

describe('time readout in the editor', () => {
  function setup(playing: boolean) {
    const store = createEditorStore(once)
    store.getState().setPlaying(playing)
    render(
      <EditorStoreProvider store={store}>
        <Editor loadImages={() => Promise.resolve()} />
      </EditorStoreProvider>,
    )
    return store
  }
  const readout = () => document.querySelector('.dm-clock') as HTMLElement

  it('sits under the active scene like a player (James, 4 Dec): "00:00" left, "00:03" right; the dot only while playing', () => {
    const store = setup(false)
    expect(readout().getAttribute('role')).toBe('timer')
    expect(readout().querySelector('.dm-clock__now')?.textContent).toBe('00:00')
    expect(readout().querySelector('.dm-clock__total')?.textContent).toBe('00:03')
    expect(readout().querySelector('.dm-readout__dot')).toBeNull()
    act(() => store.getState().setPlaying(true))
    expect(readout().querySelector('.dm-readout__dot')).toBeTruthy()
  })

  it('the length changes at once when the speed changes', () => {
    const store = setup(false)
    const id = store.getState().document.paths[0]?.id ?? ''
    act(() => store.getState().edit(setSpeed(id, 0)))
    expect(readout().querySelector('.dm-clock__total')?.textContent).toBe(clock(sceneLengthMs(store.getState().document)))
    expect(readout().querySelector('.dm-clock__total')?.textContent).toBe('00:10')
  })

  it('is Inter 13 with tabular numbers, the Figma colours, and never in an export', () => {
    const rule = /\.dm-readout\s*{([^}]*)}/.exec(editorCss)?.[1] ?? ''
    expect(rule).toMatch(/font:\s*500 13px/)
    expect(rule).toMatch(/font-variant-numeric:\s*tabular-nums/)
    expect(editorCss).toMatch(/\.dm-readout__dot\s*{[^}]*background:\s*#8b6cf0/)
    for (const dir of ['src/export', 'src/render']) {
      for (const f of readdirSync(dir).filter((n) => /\.tsx?$/.test(n) && !/\.test\./.test(n))) expect(readFileSync(`${dir}/${f}`, 'utf8'), f).not.toMatch(/readout|timeReadout/)
    }
  })
})
