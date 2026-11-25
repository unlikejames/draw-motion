// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, describe, expect, it } from 'vitest'
import { cycleLengthMs } from '../../engine'
import { makePath } from '../../engine/testHelpers'
import { objectsOnPath } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import editorCss from '../editor.css?raw'
import { makeSampleScene } from '../sampleScene'
import { bannedWordsIn } from '../words'
import { MORE_OPTIONS_SUMMARY, pathSummary, playsFor } from './PathCard'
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
const pathOf = (store: Store, id: string) => store.getState().document.paths.find((p) => p.id === id)
const speed = () => screen.getByRole('slider', { name: 'Speed' }) as HTMLInputElement
const more = () => screen.getByRole('button', { name: /^More options/ })
/** The tiles in the tray, in order: the add tiles are buttons named Image, Shape and Text; objects are tiles with a label. */
const tiles = () =>
  within(screen.getByRole('list', { name: /Add an object/ }))
    .getAllByRole('listitem')
    .map((li) => li.getAttribute('aria-label') ?? li.textContent?.trim())

describe('Path panel (Figma 262:3967): one panel about the selected path', () => {
  it('replaces the Path, Feel and Motion Panel cards: one panel, its name as the only big heading', () => {
    const { view } = setup()
    expect(view.container.querySelectorAll('.dm-panel')).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Path 1'])
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Objects', 'Feel'])
    expect(screen.queryByRole('heading', { name: 'Motion Panel' })).toBeNull()
  })

  it('the header says how many objects and how long one lap plays', () => {
    const { store } = setup()
    const path = pathOf(store, 'dev-path')
    if (!path) throw new Error('no path')
    const objects = objectsOnPath(store.getState().document, 'dev-path')
    expect(screen.getByText(pathSummary(path, objects))).toBeTruthy()
    expect(pathSummary(path, objects)).toMatch(/^3 objects · plays for \d+(\.\d)? s$/)
  })

  it('shows Objects, Feel and Speed; the rest is in a closed "More options" row', () => {
    setup()
    expect(tiles()).toEqual(['Image', 'Shape', 'Text', 'Photo', 'Star', 'SALE'])
    for (const name of ['Image', 'Shape', 'Text']) expect(screen.getByRole('button', { name: new RegExp(`^${name}$`) }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.getAllByRole('radio').map((r) => r.textContent?.trim().split(/\s/)[0])).toEqual(['Glide', 'Bounce', 'Zip', 'Steady'])
    expect(speed()).toBeTruthy()
    expect(more().getAttribute('aria-expanded')).toBe('false')
    expect(more().textContent).toContain(MORE_OPTIONS_SUMMARY)
    for (const name of ['Spacing', 'Smoothness']) expect(screen.queryByRole('slider', { name })).toBeNull()
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('"More options" opens and closes, is not an undo step, and stays open for every path of the project', () => {
    const { store } = setup()
    fireEvent.click(more())
    expect(more().getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('slider', { name: 'Spacing' })).toBeTruthy()
    expect(store.getState().moreOptionsOpen).toBe(true)
    act(() => store.getState().selectPath('sample-wave'))
    expect(more().getAttribute('aria-expanded')).toBe('true')
    act(() => void store.getState().addScene({ width: 100, height: 100, background: '#fff', paths: [makePath({ id: 'x' })], objects: [] }))
    act(() => store.getState().selectPath('x'))
    expect(more().getAttribute('aria-expanded')).toBe('true') // per project, not per scene
    fireEvent.click(more())
    expect(screen.queryByRole('slider', { name: 'Spacing' })).toBeNull()
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('Speed sets the selected path only; one drag is one undo step', () => {
    const { store } = setup()
    fireEvent.pointerDown(speed())
    for (const v of ['20', '35', '85']) fireEvent.change(speed(), { target: { value: v } })
    fireEvent.pointerUp(speed())
    expect(pathOf(store, 'dev-path')?.motion.speed).toBe(85)
    expect(pathOf(store, 'sample-wave')?.motion.speed).toBe(55)
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('the summary follows the speed', () => {
    const { store } = setup()
    fireEvent.change(speed(), { target: { value: '100' } })
    const path = pathOf(store, 'dev-path')
    if (!path) throw new Error('no path')
    expect(screen.getByText(new RegExp(`plays for ${playsFor(path, objectsOnPath(store.getState().document, 'dev-path')).replace('.', '\\.')}`))).toBeTruthy()
  })

  it('follows the selected path', () => {
    const { store } = setup()
    act(() => store.getState().selectPath('sample-wave'))
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Path 2')
    expect(tiles()).toEqual(['Image', 'Shape', 'Text', 'Circle'])
    expect(screen.getByText(/^1 object · plays for/)).toBeTruthy()
  })

  it('object tiles are named automatically, with no tooltip showing the name', () => {
    const { store, view } = setup()
    act(() => store.getState().edit((s) => ({ ...s, objects: [...s.objects, { id: 'n', pathId: 'dev-path', kind: 'shape', shape: 'star', size: 40, fill: '#000' }] })))
    expect(tiles()).toEqual(['Image', 'Shape', 'Text', 'Photo', 'Star', 'SALE', 'Star 2'])
    for (const li of view.container.querySelectorAll('.dm-tile[aria-label]')) expect(li.getAttribute('title')).toBeNull()
  })

  it('shows no Path panel when no path is selected', () => {
    const { store } = setup()
    act(() => store.getState().selectPath(null))
    expect(screen.queryByRole('slider', { name: 'Speed' })).toBeNull()
    expect(screen.getByText('Pick a path to change how it moves.')).toBeTruthy()
  })

  it('stays on the path while a pause point is selected: no Pause card in the panel', () => {
    const { store } = setup()
    act(() => store.getState().selectPause({ pathId: 'dev-path', index: 0 }))
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Path 1'])
    expect(screen.getAllByRole('radio')).toHaveLength(4)
  })

  it('uses plain words', () => {
    const { view } = setup()
    fireEvent.click(more())
    expect(bannedWordsIn(view.container.textContent ?? '')).toEqual([])
  })

  it('copies the Figma numbers: 12px padding, 16px between sections, 8px under a label, the #36312c divider', () => {
    expect(editorCss).toMatch(/\.dm-pathpanel\s*{[^}]*gap:\s*16px;[^}]*padding:\s*12px/)
    expect(editorCss).toMatch(/\.dm-section\s*{[^}]*gap:\s*8px/)
    expect(editorCss).toMatch(/\.dm-section__label\s*{[^}]*color:\s*var\(--dm-panel-muted\);[^}]*font:\s*500 14px\/normal/)
    expect(editorCss).toMatch(/\.dm-pathpanel__divider\s*{[^}]*height:\s*1px;[^}]*background:\s*#36312c/)
    expect(editorCss).toMatch(/\.dm-more__title\s*{[^}]*font:\s*600 14px\/normal/)
  })
})

describe('the path summary', () => {
  it('counts objects in plain words', () => {
    const path = makePath({ motion: { speed: 50 } })
    expect(pathSummary(path, [])).toBe(`No objects yet · plays for ${playsFor(path, [])}`)
    expect(pathSummary(path, [{ id: 'a', pathId: path.id, kind: 'shape', shape: 'circle', size: 10, fill: '#000' }])).toMatch(/^1 object · /)
  })

  it('[PBT] plays for = the longest lap of its objects, rounded to a tenth of a second', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100 }), fc.array(fc.double({ min: 0, max: 20, noNaN: true }), { maxLength: 3 }), (s, holds) => {
        const ids = ['a', 'b']
        const path = makePath({ motion: { speed: s }, pauses: holds.map((h, k) => ({ at: (k + 1) / 4, seconds: h, overrides: { b: { stops: false } } })) })
        const objects = ids.map((id) => ({ id, pathId: path.id, kind: 'shape' as const, shape: 'circle' as const, size: 10, fill: '#000' }))
        const longest = Math.max(...ids.map((id) => cycleLengthMs(path, id)))
        expect(playsFor(path, objects)).toBe(`${Math.round(longest / 100) / 10} s`)
      }),
      { numRuns: 50 },
    )
  })
})
