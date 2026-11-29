// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { forwardRef, useImperativeHandle } from 'react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { samplePlan } from '../../ai/testPlan'
import { createFakeCtx } from '../../render/testCtx'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import css from '../editor.css?raw'
import { Editor } from '../Editor'
import { makeSampleScene } from '../sampleScene'
import { applyVersion } from './useVersion'

// voice-glow and distortion-waves draw with WebGL, which jsdom has not got
vi.mock('voice-glow', () => ({
  VoiceBeam: (props: { children: ReactNode; className?: string }) => <div className={props.className}>{props.children}</div>,
}))
vi.mock('distortion-waves', () => ({
  DistortionWave: forwardRef((props: { children?: ReactNode; revealedContent?: ReactNode }, ref) => {
    useImperativeHandle(ref, () => ({ play: vi.fn(), reverse: vi.fn(), reset: vi.fn(), prepare: async () => undefined, element: null, controller: null }))
    return (
      <div>
        {props.children}
        {props.revealedContent}
      </div>
    )
  }),
}))

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: /reduce/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function setup() {
  const store = createEditorStore(makeSampleScene())
  render(
    <EditorStoreProvider store={store}>
      <Editor loadImages={() => Promise.resolve()} />
    </EditorStoreProvider>,
  )
  return store
}

const editButton = () => screen.getByRole('button', { name: 'Edit with AI' })

describe('Edit with AI in the top bar (Figma 08, 400:19832)', () => {
  it('sits next to Export, before it, after the line', () => {
    setup()
    const bar = screen.getByRole('banner', { name: 'Top bar' })
    const parts = Array.from(bar.children).map((el) => el.className)
    expect(parts.filter((c) => /dm-edit-ai|dm-export/.test(c)).map((c) => (c.includes('dm-edit-ai') ? 'edit' : 'export'))).toEqual(['edit', 'export'])
    expect(parts.indexOf('dm-topbar__divider')).toBeLessThan(parts.findIndex((c) => c.includes('dm-edit-ai')))
    expect(editButton().textContent).toBe('Edit with AI')
    expect(editButton().classList.contains('dm-pill')).toBe(true)
  })

  it('has the values read from Figma: a 42 px pill, #36312F, a 1 px #9E80FF at 60% edge, the 16 px sparkle, Medium 18/28', () => {
    const rule = /\.dm-pill\.dm-edit-ai\s*{([^}]*)}/.exec(css)?.[1] ?? ''
    expect(rule).toMatch(/--h:\s*42px/)
    expect(rule).toMatch(/--icon:\s*16px/)
    expect(rule).toMatch(/background:\s*#36312f/)
    expect(rule).toMatch(/inset 0 0 0 1px rgb\(158 128 255 \/ 60%\)/)
    expect(rule).toMatch(/font:\s*500 18px\/28px/)
  })
})

describe('opening the stage from the editor', () => {
  it('opens with the current scene as version 1 and nothing else changed; the x leaves it all as it was', () => {
    const store = setup()
    const before = store.getState()
    fireEvent.click(editButton())
    const stage = screen.getByRole('dialog', { name: "Here's your post" })
    expect(within(stage).getByRole('button', { name: 'Version 1' })).toBeTruthy()
    expect(within(stage).getByRole('timer')).toBeTruthy()
    fireEvent.click(within(stage).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog', { name: "Here's your post" })).toBeNull()
    expect(store.getState().document).toBe(before.document)
    expect(store.getState().undoStack).toBe(before.undoStack)
  })

  it('"Use this" on version 1 changes nothing and adds no undo step', () => {
    const store = setup()
    const before = store.getState()
    fireEvent.click(editButton())
    fireEvent.click(screen.getByRole('button', { name: 'Use this' }))
    expect(screen.queryByRole('dialog', { name: "Here's your post" })).toBeNull()
    expect(store.getState().document).toBe(before.document)
    expect(store.getState().undoStack).toBe(before.undoStack)
  })

  it('a new version, then "Use this": the scene becomes it in one undo step, and undo brings the old one back', async () => {
    const store = setup()
    const original = store.getState().document
    store.getState().selectPath(original.paths[0]?.id ?? null)
    const undoBefore = store.getState().undoStack.length
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ plan: { ...samplePlan, duration: 9 } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchFn)
    fireEvent.click(editButton())
    fireEvent.change(screen.getByLabelText('Ask for a change'), { target: { value: 'Make it slower' } })
    fireEvent.click(screen.getByRole('button', { name: 'Make a new version' }))
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    // what goes out: the words, the size, a photo flag and the scene told in words (never a picture)
    const body = JSON.parse(String((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body))
    expect(Object.keys(body).sort()).toEqual(['context', 'hasPhoto', 'prompt', 'size'])
    expect(body.prompt).toBe('Make it slower')
    expect(body.context).toMatch(/pixels/)
    expect(body.context).not.toMatch(/data:|blob:|base64/)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(screen.getByRole('button', { name: 'Version 2' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Use this' }))
    expect(screen.queryByRole('dialog', { name: "Here's your post" })).toBeNull()
    const s = store.getState()
    expect(s.document.duration).toBe(9)
    expect(s.document).not.toBe(original)
    expect(s.undoStack.length).toBe(undoBefore + 1)
    expect(s.selectedPathId).toBeNull()
    s.undo()
    expect(store.getState().document).toBe(original)
    store.getState().redo()
    expect(store.getState().document.duration).toBe(9)
  })
})

describe('applyVersion', () => {
  it('is one undo step, keeps the selection when its path is still there, clears it when not', () => {
    const store = createEditorStore(makeSampleScene())
    const scene = store.getState().document
    const keep = scene.paths[0]
    store.getState().selectPath(keep?.id ?? null)
    applyVersion(store, { ...scene, duration: 4 })
    expect(store.getState().selectedPathId).toBe(keep?.id)
    expect(store.getState().undoStack).toHaveLength(1)
    applyVersion(store, { ...scene, duration: 5, paths: [], objects: [] })
    expect(store.getState().selectedPathId).toBeNull()
    expect(store.getState().undoStack).toHaveLength(2)
  })
})
