// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import fc from 'fast-check'
import { afterEach, describe, expect, it } from 'vitest'
import { MAX_SMOOTHNESS } from '../../engine'
import { makePath } from '../../engine/testHelpers'
import { setDirection } from '../../store/documentEdits'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { smoothnessToSlider, sliderToSmoothness } from '../../store/smoothMap'
import editorCss from '../editor.css?raw'
import { makeSampleScene } from '../sampleScene'
import { SHOW_LINE_HINT } from './MotionPanel'
import { RightPanel } from './RightPanel'

afterEach(cleanup)

/** The Path panel with "More options" open (Figma 262:4060). */
function setup() {
  const store = createEditorStore(makeSampleScene())
  store.getState().setMoreOptionsOpen(true)
  const view = render(
    <EditorStoreProvider store={store}>
      <RightPanel />
    </EditorStoreProvider>,
  )
  return { store, view }
}

type Store = ReturnType<typeof createEditorStore>
const pathOf = (store: Store, id = 'dev-path') => store.getState().document.paths.find((p) => p.id === id)
const motionOf = (store: Store, id = 'dev-path') => pathOf(store, id)?.motion
const slider = (name: string) => screen.getByRole('slider', { name }) as HTMLInputElement
const sw = (name: string) => screen.getByRole('switch', { name })
const radio = (name: string) => screen.getByRole('radio', { name })

describe('More options (Figma 262:4060)', () => {
  it('holds Spacing, Smoothness, Direction, Loop, Back and forth and Show line while editing, in that order', () => {
    const { view } = setup()
    const content = view.container.querySelector('#dm-more-options') as HTMLElement
    const names = Array.from(content.querySelectorAll('input[type="range"], [role="radiogroup"], [role="switch"]')).map((el) =>
      el.tagName === 'INPUT'
        ? (content.querySelector(`label[for="${el.id}"]`)?.textContent ?? '')
        : (document.getElementById(el.getAttribute('aria-labelledby') ?? '')?.textContent ?? ''),
    )
    expect(names.filter(Boolean)).toEqual(['Spacing', 'Smoothness', 'Direction', 'Loop', 'Back and forth', 'Show line while editing'])
    expect(screen.queryByRole('switch', { name: 'Reverse' })).toBeNull()
    expect(screen.queryByText(/Face Direction/i)).toBeNull()
  })

  it('"Show line while editing" says it never shows in the video, and switches the line as one undo step', () => {
    const { store } = setup()
    expect(screen.getByText(SHOW_LINE_HINT).textContent).toBe('Never shows in your video')
    expect(document.getElementById(sw('Show line while editing').getAttribute('aria-describedby') ?? '')?.textContent).toBe(SHOW_LINE_HINT)
    fireEvent.click(sw('Show line while editing'))
    expect(pathOf(store)?.showLine).toBe(false)
    fireEvent.click(sw('Show line while editing'))
    expect(pathOf(store)?.showLine).toBeUndefined()
    expect(store.getState().undoStack).toHaveLength(2)
    expect(store.getState().hiddenPathIds.size).toBe(0) // not the Motion Stack eye
  })

  it('Spacing and Smoothness: values for screen readers only; one drag is one undo step', () => {
    const { store } = setup()
    expect(slider('Spacing').getAttribute('aria-valuetext')).toBe('12 percent')
    expect(slider('Smoothness').getAttribute('aria-valuetext')).toBe(`${Math.round(smoothnessToSlider(0.3))} percent`)
    expect(screen.queryByText('12 percent')).toBeNull()
    for (const name of ['Spacing', 'Smoothness']) {
      fireEvent.pointerDown(slider(name))
      for (const v of ['10', '20', '30', '60']) fireEvent.change(slider(name), { target: { value: v } })
      fireEvent.pointerUp(slider(name))
    }
    expect(store.getState().undoStack).toHaveLength(2)
    expect(motionOf(store)?.spacing).toBe(60)
    expect(motionOf(store, 'sample-wave')?.spacing).toBe(0)
  })

  it('Smoothness maps in a straight line from 0 to the engine maximum', () => {
    const { store } = setup()
    fireEvent.change(slider('Smoothness'), { target: { value: '100' } })
    expect(motionOf(store)?.smoothness).toBe(MAX_SMOOTHNESS)
    fireEvent.change(slider('Smoothness'), { target: { value: '50' } })
    expect(motionOf(store)?.smoothness).toBeCloseTo(MAX_SMOOTHNESS / 2, 10)
  })

  it('Direction: Forward is chosen at first; Backward is one undo step; arrow keys switch it; forward stores no field', async () => {
    const { store } = setup()
    expect(radio('Forward').getAttribute('aria-checked')).toBe('true')
    await userEvent.click(radio('Backward'))
    expect(motionOf(store)?.direction).toBe('backward')
    expect(radio('Backward').getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(radio('Backward'), { key: 'ArrowLeft' })
    expect(motionOf(store)?.direction).toBeUndefined()
    expect(store.getState().undoStack).toHaveLength(2)
    expect(editorCss).toMatch(/\.dm-segmented__option--on\s*{[^}]*background:\s*var\(--dm-accent\)/)
  })

  it('Loop and Back and forth switch the path, each press one undo step', async () => {
    const { store } = setup()
    await userEvent.click(sw('Loop'))
    expect(motionOf(store)?.loop).toBe(false)
    await userEvent.click(sw('Back and forth'))
    expect(motionOf(store)?.reverse).toBe(true)
    expect(sw('Back and forth').getAttribute('aria-checked')).toBe('true')
    expect(store.getState().undoStack).toHaveLength(2)
  })

  it('leaves face direction as it was', () => {
    const { store } = setup()
    const before = motionOf(store)?.faceDirection
    fireEvent.click(sw('Back and forth'))
    fireEvent.click(radio('Backward'))
    expect(motionOf(store)?.faceDirection).toBe(before)
  })

  it('follows the selected path', () => {
    const { store } = setup()
    act(() => store.getState().selectPath('sample-wave'))
    expect(slider('Spacing').value).toBe('0')
  })

  it('[PBT] spacing and smoothness stay in range for any slider input, and the switches match the store', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), fc.boolean(), fc.boolean(), (spacing, smooth, loop, reverse) => {
        const { store } = setup()
        fireEvent.change(slider('Spacing'), { target: { value: String(spacing) } })
        fireEvent.change(slider('Smoothness'), { target: { value: String(smooth) } })
        if (loop !== (motionOf(store)?.loop ?? false)) fireEvent.click(sw('Loop'))
        if (reverse !== (motionOf(store)?.reverse ?? false)) fireEvent.click(sw('Back and forth'))
        const m = motionOf(store)
        expect(m?.spacing).toBe(spacing)
        expect(sliderToSmoothness(smooth)).toBe(m?.smoothness)
        expect(sw('Loop').getAttribute('aria-checked')).toBe(String(loop))
        expect(sw('Back and forth').getAttribute('aria-checked')).toBe(String(reverse))
        cleanup()
      }),
      { numRuns: 20 },
    )
  })
})

describe('setDirection', () => {
  it('stores only backward, keeps the rest, and returns the same scene when nothing changes', () => {
    const scene = { width: 10, height: 10, background: '#fff', paths: [makePath({ id: 'p' })], objects: [] }
    expect(setDirection('p', 'forward')(scene)).toBe(scene)
    const back = setDirection('p', 'backward')(scene)
    expect(back.paths[0].motion).toEqual({ ...scene.paths[0].motion, direction: 'backward' })
    expect(setDirection('p', 'backward')(back)).toBe(back)
    expect(setDirection('p', 'forward')(back).paths[0].motion).toEqual(scene.paths[0].motion)
    expect(setDirection('zz', 'backward')(scene)).toBe(scene)
  })
})
