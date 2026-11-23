// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import fc from 'fast-check'
import { afterEach, describe, expect, it } from 'vitest'
import { MAX_SMOOTHNESS } from '../../engine'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { smoothnessToSlider, sliderToSmoothness } from '../../store/smoothMap'
import { makeSampleScene } from '../sampleScene'
import { bannedWordsIn } from '../words'
import { RightPanel } from './RightPanel'

afterEach(cleanup)

function setup() {
  const store = createEditorStore(makeSampleScene())
  const view = render(
    <EditorStoreProvider store={store}>
      <RightPanel />
    </EditorStoreProvider>,
  )
  return { store, view }
}

type Store = ReturnType<typeof createEditorStore>
const motionOf = (store: Store, id = 'dev-path') => store.getState().document.paths.find((p) => p.id === id)?.motion
const slider = (name: string) => screen.getByRole('slider', { name }) as HTMLInputElement
const sw = (name: string) => screen.getByRole('switch', { name })

describe('Motion panel', () => {
  it('has Smoothness and Speed sliders and Loop and Reverse switches, and no Face Direction', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Motion Panel' })).toBeTruthy()
    expect(slider('Smoothness')).toBeTruthy()
    expect(slider('Speed')).toBeTruthy()
    expect(sw('Loop').getAttribute('aria-checked')).toBe('true')
    expect(sw('Reverse').getAttribute('aria-checked')).toBe('false')
    expect(screen.queryByText(/Face Direction/i)).toBeNull()
  })

  it('the cards come in the Figma order: Path, Feel, Motion Panel', () => {
    setup()
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Path', 'Feel', 'Motion Panel'])
  })

  it('shows the slider values to screen readers, not on screen', () => {
    setup()
    expect(slider('Speed').getAttribute('aria-valuetext')).toBe('40 percent')
    expect(slider('Smoothness').getAttribute('aria-valuetext')).toBe(`${Math.round(smoothnessToSlider(0.3))} percent`)
    expect(screen.queryByText('40 percent')).toBeNull()
  })

  it('Speed sets the speed on the selected path only', () => {
    const { store } = setup()
    fireEvent.change(slider('Speed'), { target: { value: '85' } })
    expect(motionOf(store)?.speed).toBe(85)
    expect(motionOf(store, 'sample-wave')?.speed).toBe(55)
  })

  it('Smoothness maps in a straight line from 0 to the engine maximum', () => {
    const { store } = setup()
    fireEvent.change(slider('Smoothness'), { target: { value: '100' } })
    expect(motionOf(store)?.smoothness).toBe(MAX_SMOOTHNESS)
    fireEvent.change(slider('Smoothness'), { target: { value: '0' } })
    expect(motionOf(store)?.smoothness).toBe(0)
    fireEvent.change(slider('Smoothness'), { target: { value: '50' } })
    expect(motionOf(store)?.smoothness).toBeCloseTo(MAX_SMOOTHNESS / 2, 10)
  })

  it('one drag is one undo step, for both sliders', () => {
    const { store } = setup()
    for (const name of ['Speed', 'Smoothness']) {
      fireEvent.pointerDown(slider(name))
      for (const v of ['10', '20', '30', '60']) fireEvent.change(slider(name), { target: { value: v } })
      fireEvent.pointerUp(slider(name))
    }
    expect(store.getState().undoStack).toHaveLength(2)
    store.getState().undo()
    store.getState().undo()
    expect(motionOf(store)?.speed).toBe(40)
  })

  it('Loop and Reverse switch the path, each press one undo step, and the switch state follows', async () => {
    const { store } = setup()
    await userEvent.click(sw('Loop'))
    expect(motionOf(store)?.loop).toBe(false)
    expect(sw('Loop').getAttribute('aria-checked')).toBe('false')
    await userEvent.click(sw('Reverse'))
    expect(motionOf(store)?.reverse).toBe(true)
    expect(sw('Reverse').getAttribute('aria-checked')).toBe('true')
    expect(store.getState().undoStack).toHaveLength(2)
  })

  it('leaves face direction as it was', () => {
    const { store } = setup()
    const before = motionOf(store)?.faceDirection
    fireEvent.change(slider('Speed'), { target: { value: '70' } })
    fireEvent.click(sw('Reverse'))
    expect(motionOf(store)?.faceDirection).toBe(before)
  })

  it('follows the selected path', () => {
    const { store } = setup()
    act(() => store.getState().selectPath('sample-diagonal'))
    expect(slider('Speed').value).toBe('55')
  })

  it('stays in place while a pause point is selected, below the Pause point card', () => {
    const { store } = setup()
    act(() => store.getState().selectPause({ pathId: 'dev-path', index: 0 }))
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Path', 'Pause point', 'Motion Panel'])
  })

  it('uses plain words', () => {
    const { view } = setup()
    expect(bannedWordsIn(view.container.textContent ?? '')).toEqual([])
  })

  it('[PBT] speed and smoothness stay in range for any slider input, and the switches match the store', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), fc.boolean(), fc.boolean(), (speed, smooth, loop, reverse) => {
        const { store } = setup()
        fireEvent.change(slider('Speed'), { target: { value: String(speed) } })
        fireEvent.change(slider('Smoothness'), { target: { value: String(smooth) } })
        if (loop !== (motionOf(store)?.loop ?? false)) fireEvent.click(sw('Loop'))
        if (reverse !== (motionOf(store)?.reverse ?? false)) fireEvent.click(sw('Reverse'))
        const m = motionOf(store)
        expect(m?.speed).toBe(speed)
        expect((m?.smoothness ?? -1) >= 0 && (m?.smoothness ?? 2) <= MAX_SMOOTHNESS).toBe(true)
        expect(Math.abs(smoothnessToSlider(m?.smoothness ?? 0) - smooth)).toBeLessThan(0.01)
        expect(sliderToSmoothness(smooth)).toBe(m?.smoothness)
        expect(sw('Loop').getAttribute('aria-checked')).toBe(String(loop))
        expect(sw('Reverse').getAttribute('aria-checked')).toBe(String(reverse))
        cleanup()
      }),
      { numRuns: 20 },
    )
  })
})
