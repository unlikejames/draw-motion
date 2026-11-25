// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { normalizePauses } from '../../engine'
import type { PausePoint } from '../../engine'
import { createFakeCtx } from '../../render/testCtx'
import { samePauseForAll, setPauseDefault } from '../../store/documentEdits'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { holdFor } from '../../store/pauseHolds'
import { PreviewCanvas } from '../canvas/PreviewCanvas'
import editorCss from '../editor.css?raw'
import { makeSampleScene } from '../sampleScene'
import { runKeyAction } from '../useKeyboard'
import { bannedWordsIn } from '../words'
import { EACH_HINT, POINTER_GAP, POPOVER_WIDTH, popoverPlace } from './PauseCard'
import { RightPanel } from './RightPanel'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function setup() {
  const store = createEditorStore(makeSampleScene())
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
const popover = () => screen.getByRole('dialog', { name: /^Pause point/ })
const field = (name: RegExp) => within(popover()).getByRole('textbox', { name }) as HTMLInputElement
const openEach = () => fireEvent.click(within(popover()).getByRole('button', { name: /Different time for each object/ }))
const rowOf = (name: string) => within(popover()).getByRole('group', { name: `Seconds for ${name}` })

describe('Pause point popover (Figma 262:4654)', () => {
  it('a click on a marker opens it with "Pause here", the seconds and the link; the panel stays on the path', () => {
    const { store } = setup()
    expect(store.getState().selectedPause).toEqual({ pathId: 'dev-path', index: 0 })
    expect(within(popover()).getByRole('heading', { name: 'Pause here' })).toBeTruthy()
    expect(field(/^Seconds for every object/).value).toBe('1.5')
    expect(within(popover()).getByText('sec')).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toContain('Path 1')
    expect(screen.queryByRole('list', { name: 'Who stops here' })).toBeNull() // no Pause card in the panel
  })

  it('"Pause here" sets the time for every object, typed or stepped, one undo step each', async () => {
    const { store } = setup()
    await userEvent.clear(field(/^Seconds for every object/))
    await userEvent.type(field(/^Seconds for every object/), '200{Enter}')
    expect(['photo', 'star', 'label'].map((id) => holdFor(pauseOf(store), id))).toEqual([200, 200, 200])
    fireEvent.click(within(popover()).getByRole('button', { name: 'Less time' }))
    expect(pauseOf(store).seconds).toBe(199.5)
    expect(store.getState().undoStack).toHaveLength(2)
  })

  it('"Different time for each object" opens the Each object view in the same popover', () => {
    setup()
    openEach()
    expect(popover().getAttribute('aria-label')).toBe('Pause point: each object')
    expect(within(popover()).getByRole('button', { name: 'Back to Pause here' }).textContent).toContain('Each object')
    expect(within(popover()).getByText(EACH_HINT).textContent).toBe('0 s means it passes without stopping')
    const rows = within(within(popover()).getByRole('list', { name: 'Each object' })).getAllByRole('listitem')
    expect(rows.map((r) => r.querySelector('.dm-each-row__name')?.textContent)).toEqual(['Photo', 'Star', 'SALE'])
    for (const r of rows) expect(r.querySelector('.dm-each-row__thumb')).not.toBeNull()
    expect(within(rowOf('Star')).getByRole('textbox').getAttribute('aria-label')).toBe('Seconds for Star')
    expect(within(rowOf('Star')).getByText('s')).toBeTruthy()
  })

  it('each object has its own typeable time; 0 means it passes; the others keep theirs', async () => {
    const { store } = setup()
    openEach()
    const star = within(rowOf('Star')).getByRole('textbox') as HTMLInputElement
    await userEvent.clear(star)
    await userEvent.type(star, '0{Enter}')
    expect(pauseOf(store).overrides).toEqual({ star: { stops: false } })
    expect(star.closest('label')?.className).toContain('dm-stepper__value--zero')
    fireEvent.click(within(rowOf('SALE')).getByRole('button', { name: 'More time' }))
    expect(holdFor(pauseOf(store), 'label')).toBe(2)
    expect(holdFor(pauseOf(store), 'photo')).toBe(1.5)
    expect(normalizePauses([pauseOf(store)], 'star')[0]?.ms ?? 0).toBe(0)
    expect(store.getState().undoStack).toHaveLength(2)
  })

  it('"Use the same time for all" gives everyone the pause point\'s time again, as one undo step', () => {
    const { store } = setup()
    openEach()
    const same = within(popover()).getByRole('button', { name: 'Use the same time for all' }) as HTMLButtonElement
    expect(same.disabled).toBe(true) // nothing to undo yet
    fireEvent.click(within(rowOf('Star')).getByRole('button', { name: 'Less time' }))
    fireEvent.click(within(rowOf('SALE')).getByRole('button', { name: 'More time' }))
    fireEvent.click(same)
    expect(pauseOf(store).overrides).toBeUndefined()
    expect(store.getState().undoStack).toHaveLength(3)
  })

  it('the back arrow goes back to "Pause here"', () => {
    setup()
    openEach()
    fireEvent.click(within(popover()).getByRole('button', { name: 'Back to Pause here' }))
    expect(within(popover()).getByRole('heading', { name: 'Pause here' })).toBeTruthy()
  })

  it('Escape closes it (inside a field, the first Escape only cancels the typing)', async () => {
    const { store } = setup()
    const f = field(/^Seconds for every object/)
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

  it('opens again on the next marker click, at "Pause here"', () => {
    const { store } = setup()
    openEach()
    act(() => store.getState().selectPause(null))
    fireEvent.click(screen.getByRole('button', { name: /^Pause point 1 of 1 on Path 1/ }))
    expect(within(popover()).getByRole('heading', { name: 'Pause here' })).toBeTruthy()
  })

  it('a hidden path or line has no popover', () => {
    const { store } = setup()
    act(() => store.getState().toggleHidden('dev-path'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('uses plain words', () => {
    setup()
    openEach()
    expect(bannedWordsIn(popover().textContent ?? '')).toEqual([])
  })

  it('copies the Figma numbers', () => {
    expect(POPOVER_WIDTH).toEqual({ main: 274, each: 298 })
    expect(editorCss).toMatch(/\.dm-pause-popover\s*{[^}]*gap:\s*10px;[^}]*width:\s*274px;[^}]*padding:\s*12px;[^}]*border:\s*1px solid #36312c;[^}]*border-radius:\s*14px/)
    expect(editorCss).toMatch(/\.dm-stepper--pause\s*{[^}]*gap:\s*8px;[^}]*width:\s*248px/)
    expect(editorCss).toMatch(/\.dm-each-row\s*{[^}]*width:\s*272px;[^}]*padding:\s*6px 6px 6px 8px;[^}]*border-radius:\s*8px;[^}]*background:\s*#292524/)
    expect(editorCss).toMatch(/\.dm-stepper__value--small\s*{[^}]*width:\s*56px;[^}]*height:\s*28px/)
    expect(editorCss).toMatch(/\.dm-pause-popover__same\s*{[^}]*color:\s*#818cf8/)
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
  const scene = (pause: PausePoint) => ({ width: 10, height: 10, background: '#fff', paths: [{ ...makeSampleScene().paths[0], id: 'p', pauses: [pause] }], objects: [] })

  it('setPauseDefault keeps own times, and drops the ones that now equal the new time', () => {
    const s = scene({ at: 0.5, seconds: 1, overrides: { a: { stops: true, seconds: 3 }, b: { stops: false }, c: { stops: true } } })
    expect(setPauseDefault('p', 0, 3)(s).paths[0].pauses[0]).toEqual({ at: 0.5, seconds: 3, overrides: { b: { stops: false } } })
    expect(setPauseDefault('p', 0, 0)(s).paths[0].pauses[0]).toEqual({ at: 0.5, seconds: 0, overrides: { a: { stops: true, seconds: 3 } } })
    expect(setPauseDefault('p', 0, 1)(s)).toBe(s)
    expect(setPauseDefault('p', 0, 9999)(s).paths[0].pauses[0].seconds).toBe(600)
    expect(setPauseDefault('p', 4, 2)(s)).toBe(s)
  })

  it('samePauseForAll drops every own time', () => {
    const s = scene({ at: 0.5, seconds: 1, overrides: { a: { stops: false } } })
    expect(samePauseForAll('p', 0)(s).paths[0].pauses[0]).toEqual({ at: 0.5, seconds: 1 })
    const plain = scene({ at: 0.5, seconds: 1 })
    expect(samePauseForAll('p', 0)(plain)).toBe(plain)
  })

  it('[PBT] after setPauseDefault every object without its own time holds for the new time', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 600, noNaN: true }), fc.boolean(), (t, own) => {
        const s = scene({ at: 0.5, seconds: 1, overrides: own ? { a: { stops: true, seconds: 7 } } : undefined })
        const pause = setPauseDefault('p', 0, t)(s).paths[0].pauses[0]
        expect(holdFor(pause, 'b')).toBe(Math.round(t * 100) / 100)
        expect(holdFor(pause, 'a')).toBe(own ? 7 : Math.round(t * 100) / 100)
      }),
    )
  })
})
