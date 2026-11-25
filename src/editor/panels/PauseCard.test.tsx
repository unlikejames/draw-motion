// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { normalizePauses } from '../../engine'
import type { PausePoint } from '../../engine'
import { makePath } from '../../engine/testHelpers'
import type { MotionObject, Scene } from '../../render/scene'
import { createFakeCtx } from '../../render/testCtx'
import { setPauseAll, setPauseSeconds } from '../../store/documentEdits'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { holdFor } from '../../store/pauseHolds'
import { PreviewCanvas } from '../canvas/PreviewCanvas'
import editorCss from '../editor.css?raw'
import { makeSampleScene } from '../sampleScene'
import { runKeyAction } from '../useKeyboard'
import { bannedWordsIn } from '../words'
import { MAX_ROWS_SHOWN, POINTER_GAP, POPOVER_WIDTH, popoverPlace, sharedHold } from './PauseCard'
import { RightPanel } from './RightPanel'
import { MIXED } from './SecondsField'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function setup(scene: Scene = makeSampleScene()) {
  const store = createEditorStore(scene)
  const view = render(
    <EditorStoreProvider store={store}>
      <PreviewCanvas loadImages={() => Promise.resolve()} />
      <RightPanel />
    </EditorStoreProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: /^Pause point 1 of 1 on Path 1/ }))
  return { store, view }
}

type Store = ReturnType<typeof createEditorStore>
const pauseOf = (store: Store) => store.getState().document.paths[0]?.pauses[0] as PausePoint
const popover = () => screen.getByRole('dialog', { name: 'Pause point' })
const group = (name: string) => within(popover()).getByRole('group', { name: `Seconds for ${name}` })
const field = (name: string) => within(group(name)).getByRole('textbox') as HTMLInputElement

/** A scene whose first path has `n` objects and one pause point. */
function sceneWith(n: number): Scene {
  const objects: MotionObject[] = Array.from({ length: n }, (_, k) => ({ id: `o${k}`, pathId: 'p', kind: 'shape', shape: 'circle', size: 20, fill: '#000' }))
  return { width: 1000, height: 1000, background: '#fff', paths: [makePath({ id: 'p', points: [{ x: 100, y: 500 }, { x: 900, y: 500 }], pauses: [{ at: 0.5, seconds: 3 }] })], objects }
}

describe('Pause popover in one step (Figma 276:2511)', () => {
  it('a click on a marker opens "Pause here" with every object already listed: no link, no second view, no back arrow', () => {
    const { store } = setup()
    expect(store.getState().selectedPause).toEqual({ pathId: 'dev-path', index: 0 })
    expect(within(popover()).getByRole('heading', { name: 'Pause here' })).toBeTruthy()
    expect(within(popover()).getByText('All objects')).toBeTruthy()
    const rows = within(within(popover()).getByRole('list', { name: 'Each object' })).getAllByRole('listitem')
    expect(rows.map((r) => r.querySelector('.dm-each-row__name')?.textContent)).toEqual(['Photo', 'Star', 'SALE'])
    for (const r of rows) expect(r.querySelector('.dm-each-row__thumb')).not.toBeNull()
    expect(within(popover()).queryByRole('button', { name: /Different time|Back|Use the same time/ })).toBeNull()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toContain('Path 1') // the panel stays on the path
  })

  it('"All objects" shows the shared time, and "–" when the times differ', () => {
    const { store } = setup()
    expect(field('all objects').value).toBe('1.5')
    fireEvent.click(within(group('Star')).getByRole('button', { name: 'More time' }))
    expect(field('all objects').value).toBe(MIXED)
    expect(MIXED).toBe('–')
    expect(within(group('all objects')).queryByText('s')).toBeNull() // no unit next to the dash
    expect(holdFor(pauseOf(store), 'star')).toBe(2)
  })

  it('typing in "All objects" gives everyone that time, as one undo step; ± step from the shared time', async () => {
    const { store } = setup()
    fireEvent.click(within(group('Star')).getByRole('button', { name: 'Less time' }))
    await userEvent.clear(field('all objects'))
    await userEvent.type(field('all objects'), '200{Enter}')
    expect(['photo', 'star', 'label'].map((id) => holdFor(pauseOf(store), id))).toEqual([200, 200, 200])
    expect(pauseOf(store).overrides).toBeUndefined()
    fireEvent.click(within(group('all objects')).getByRole('button', { name: 'Less time' }))
    expect(pauseOf(store).seconds).toBe(199.5)
    expect(store.getState().undoStack).toHaveLength(3)
  })

  it('changing one object afterwards changes only that object; 0 means it passes', async () => {
    const { store } = setup()
    await userEvent.clear(field('Star'))
    await userEvent.type(field('Star'), '0{Enter}')
    expect(pauseOf(store).overrides).toEqual({ star: { stops: false } })
    expect(field('Star').closest('label')?.className).toContain('dm-stepper__value--zero')
    expect(holdFor(pauseOf(store), 'photo')).toBe(1.5)
    expect(normalizePauses([pauseOf(store)], 'star')[0]?.ms ?? 0).toBe(0)
  })

  it('a path with one object shows just the single stepper', () => {
    const { store } = setup(sceneWith(1))
    expect(within(popover()).queryByText('All objects')).toBeNull()
    expect(within(popover()).queryByRole('list')).toBeNull()
    expect(popover().querySelector('.dm-stepper--pause')).not.toBeNull()
    expect(within(popover()).getByText('sec')).toBeTruthy()
    fireEvent.click(within(popover()).getByRole('button', { name: 'More time' }))
    expect(holdFor(pauseOf(store), 'o0')).toBe(3.5)
  })

  it('a path with no objects yet also shows the single stepper (the time new objects get)', () => {
    const { store } = setup(sceneWith(0))
    fireEvent.click(within(popover()).getByRole('button', { name: 'Less time' }))
    expect(pauseOf(store).seconds).toBe(2.5)
  })

  it('more than 5 objects: the list scrolls inside the popover', () => {
    setup(sceneWith(MAX_ROWS_SHOWN + 1))
    const list = within(popover()).getByRole('list', { name: 'Each object' })
    expect(list.className).toContain('dm-pause-popover__rows--scroll')
    expect(editorCss).toMatch(/\.dm-pause-popover__rows--scroll\s*{[^}]*max-height:\s*240px;[^}]*overflow-y:\s*auto/)
    cleanup()
    setup(sceneWith(MAX_ROWS_SHOWN))
    expect(within(popover()).getByRole('list', { name: 'Each object' }).className).not.toContain('--scroll')
  })

  it('the rows only set times: clicking a row does not select the object or change the panel', () => {
    const { store } = setup()
    fireEvent.click(within(popover()).getAllByRole('listitem')[0] as HTMLElement)
    expect(store.getState().selectedPause).not.toBeNull()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toContain('Path 1')
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('Escape closes it (inside a field, the first Escape only cancels the typing)', async () => {
    const { store } = setup()
    const f = field('all objects')
    await userEvent.clear(f)
    await userEvent.type(f, '9{Escape}')
    expect(f.value).toBe('1.5')
    expect(store.getState().selectedPause).not.toBeNull()
    fireEvent.keyDown(f, { key: 'Escape' })
    expect(store.getState().selectedPause).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(store.getState().selectedPathId).toBe('dev-path') // the path stays selected
  })

  it('Escape from anywhere in the editor closes it before anything else', () => {
    const { store } = setup()
    act(() => void runKeyAction('escape', store))
    expect(store.getState().selectedPause).toBeNull()
    expect(store.getState().selectedPathId).toBe('dev-path')
  })

  it('a press outside closes it; a press inside does not', () => {
    const { store } = setup()
    fireEvent.pointerDown(within(popover()).getByRole('heading', { name: 'Pause here' }))
    expect(store.getState().selectedPause).not.toBeNull()
    fireEvent.pointerDown(screen.getByRole('slider', { name: 'Speed' }))
    expect(store.getState().selectedPause).toBeNull()
  })

  it('a hidden path has no popover', () => {
    const { store } = setup()
    act(() => store.getState().toggleHidden('dev-path'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('uses plain words', () => {
    setup()
    expect(bannedWordsIn(popover().textContent ?? '')).toEqual([])
  })

  it('copies the Figma numbers', () => {
    expect(POPOVER_WIDTH).toEqual({ single: 274, list: 298 })
    expect(editorCss).toMatch(/\.dm-pause-popover\s*{[^}]*gap:\s*10px;[^}]*width:\s*274px;[^}]*padding:\s*12px;[^}]*border:\s*1px solid #36312c;[^}]*border-radius:\s*14px/)
    expect(editorCss).toMatch(/\.dm-pause-popover--list\s*{[^}]*width:\s*298px/)
    expect(editorCss).toMatch(/\.dm-stepper--pause\s*{[^}]*gap:\s*8px;[^}]*width:\s*248px/)
    expect(editorCss).toMatch(/\.dm-each-row\s*{[^}]*width:\s*272px;[^}]*padding:\s*6px 6px 6px 8px;[^}]*border-radius:\s*8px;[^}]*background:\s*#292524/)
    expect(editorCss).toMatch(/\.dm-pause-popover__divider\s*{[^}]*width:\s*272px;[^}]*height:\s*1px;[^}]*background:\s*rgb\(255 255 255 \/ 10%\)/)
    expect(editorCss).toMatch(/\.dm-stepper__value--small\s*{[^}]*width:\s*56px;[^}]*height:\s*28px/)
    expect(editorCss).not.toMatch(/dm-pause-popover__(same|link|back)/)
    expect(editorCss).toMatch(/\.dm-pause-popover,\n/) // drawn at the UI scale, like the panels
  })
})

describe('where the popover goes', () => {
  it('centred under the marker, its pointer up to the marker (Figma: marker at 601, 481; popover at 464, 510)', () => {
    expect(popoverPlace({ x: 601, y: 481 }, 274, 1440, 1)).toEqual({ left: 464, top: 481 + POINTER_GAP + 7, pointerLeft: 601 - 464 - 8 })
  })

  it('[PBT] stays inside the workspace and the pointer still points at the marker', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1440, noNaN: true }), fc.double({ min: 0, max: 1000, noNaN: true }), fc.constantFrom(274, 298), fc.constantFrom(0.9, 1), (x, y, w, scale) => {
        const p = popoverPlace({ x, y }, w, 1440, scale)
        expect(p.left).toBeGreaterThanOrEqual(8)
        expect(p.left + w * scale).toBeLessThanOrEqual(1440 - 8 + 1e-9)
        expect(p.left + (p.pointerLeft + 8) * scale).toBeCloseTo(x, 6)
        expect(p.top).toBeGreaterThan(y)
      }),
    )
  })
})

describe('the pause edits', () => {
  const scene = (pause: PausePoint): Scene => ({ width: 10, height: 10, background: '#fff', paths: [makePath({ id: 'p', pauses: [pause] })], objects: [] })

  it('setPauseAll gives everyone the time and drops own times; same scene when nothing changes', () => {
    const s = scene({ at: 0.5, seconds: 1, overrides: { a: { stops: true, seconds: 3 }, b: { stops: false } } })
    expect(setPauseAll('p', 0, 3)(s).paths[0].pauses[0]).toEqual({ at: 0.5, seconds: 3 })
    expect(setPauseAll('p', 0, 9999)(s).paths[0].pauses[0].seconds).toBe(600)
    const plain = scene({ at: 0.5, seconds: 1 })
    expect(setPauseAll('p', 0, 1)(plain)).toBe(plain)
    expect(setPauseAll('p', 4, 2)(s)).toBe(s)
    expect(setPauseAll('p', 0, Number.NaN)(s)).toBe(s)
  })

  it('[PBT] after setPauseAll every object holds the same time and "All objects" shows it; one change then shows "–"', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 590, noNaN: true }), (t) => {
        const ids = ['a', 'b', 'c']
        const s = scene({ at: 0.5, seconds: 1, overrides: { a: { stops: true, seconds: 7 } } })
        const all = setPauseAll('p', 0, t)(s)
        const pause = all.paths[0].pauses[0]
        const want = Math.round(t * 100) / 100
        expect(ids.map((id) => holdFor(pause, id))).toEqual([want, want, want])
        expect(sharedHold(pause, ids)).toBe(want)
        const one = setPauseSeconds('p', 0, 'b', want + 5)(all).paths[0].pauses[0]
        expect(sharedHold(one, ids)).toBeNull()
        expect(holdFor(one, 'a')).toBe(want)
      }),
    )
  })
})
