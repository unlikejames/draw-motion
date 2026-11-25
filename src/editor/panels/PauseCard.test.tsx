// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import fc from 'fast-check'
import { afterEach, describe, expect, it } from 'vitest'
import { normalizePauses } from '../../engine'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { holdFor } from '../../store/pauseHolds'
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
  act(() => store.getState().selectPause({ pathId: 'dev-path', index: 0 }))
  return { store, view }
}

type Store = ReturnType<typeof createEditorStore>
const pauseOf = (store: Store) => store.getState().document.paths[0]?.pauses[0]
const rows = () => within(screen.getByRole('list', { name: 'Who stops here' })).getAllByRole('button')
const row = (name: string) => rows().find((r) => r.textContent?.includes(name)) as HTMLElement
const more = () => screen.getByRole('button', { name: 'More time' }) as HTMLButtonElement
const less = () => screen.getByRole('button', { name: 'Less time' }) as HTMLButtonElement
const field = () => screen.getByRole('textbox', { name: /^Seconds/ }) as HTMLInputElement
const value = () => field().value

describe('Pause point card: layout', () => {
  it('sits between the Path card and the Motion panel, in place of the Feel card', () => {
    setup()
    const headings = screen.getAllByRole('heading').map((h) => h.textContent)
    expect(headings).toEqual(['Path', 'Pause point', 'Motion Panel'])
    expect(screen.queryByRole('radiogroup')).toBeNull()
  })

  it('lists every object in train order; everyone holds for the point\'s own seconds', () => {
    setup()
    expect(rows().map((r) => r.querySelector('.dm-pause-row__name')?.textContent)).toEqual(['Photo', 'Star', 'SALE'])
    expect(rows().map((r) => r.querySelector('.dm-chip')?.textContent)).toEqual(['1.5s', '1.5s', '1.5s'])
    expect(screen.queryByText(/Passes/i)).toBeNull()
  })

  it('selects the first object when it opens, and shows its seconds in the stepper', () => {
    setup()
    expect(row('Photo').getAttribute('aria-pressed')).toBe('true')
    expect(row('Photo').className).toContain('dm-pause-row--selected')
    expect(value()).toBe('1.5')
    expect(screen.getByRole('group', { name: 'Seconds for Photo' })).toBeTruthy()
  })

  it('has no stop or pass button, no quick picks, no position text and no footer link', () => {
    setup()
    expect(screen.queryByRole('button', { name: /pass|stop here|Make .* stop/i })).toBeNull()
    expect(screen.queryByText(/^0\.5s$|^2s$|^3s$/)).toBeNull()
    expect(screen.queryByText(/position|% of the path/i)).toBeNull()
    expect(screen.queryByText('Remove pause point')).toBeNull()
  })

  it('uses plain words', () => {
    const { view } = setup()
    expect(bannedWordsIn(view.container.textContent ?? '')).toEqual([])
  })
})

describe('Pause point card: seconds per object', () => {
  it('+ and − change only the selected object, by half a second, one undo step each', async () => {
    const { store } = setup()
    await userEvent.click(row('SALE'))
    expect(value()).toBe('1.5')
    await userEvent.click(more())
    await userEvent.click(more())
    expect(value()).toBe('2.5')
    expect(holdFor(pauseOf(store) as never, 'label')).toBe(2.5)
    expect(holdFor(pauseOf(store) as never, 'photo')).toBe(1.5)
    expect(row('SALE').querySelector('.dm-chip')?.textContent).toBe('2.5s')
    expect(row('Star').querySelector('.dm-chip')?.textContent).toBe('1.5s')
    expect(store.getState().undoStack).toHaveLength(2)
  })

  it('at 0 the chip disappears and the row fades; the object passes through', async () => {
    const { store } = setup()
    await userEvent.click(row('Star'))
    for (let k = 0; k < 3; k++) await userEvent.click(less())
    expect(value()).toBe('0')
    expect(less().disabled).toBe(true)
    expect(row('Star').querySelector('.dm-chip')).toBeNull()
    expect(row('Star').className).toContain('dm-pause-row--passes')
    expect(row('Photo').querySelector('.dm-chip')).not.toBeNull()
    expect(pauseOf(store)?.overrides).toEqual({ star: { stops: false } })
  })

  it('coming back up from 0 gives the object its own hold; matching the default removes the override', async () => {
    const { store } = setup()
    await userEvent.click(row('Star'))
    for (let k = 0; k < 3; k++) await userEvent.click(less())
    await userEvent.click(more())
    expect(pauseOf(store)?.overrides).toEqual({ star: { stops: true, seconds: 0.5 } })
    await userEvent.click(more())
    await userEvent.click(more())
    expect(value()).toBe('1.5')
    expect(pauseOf(store)?.overrides).toBeUndefined()
  })

  it('stops at 600 seconds', async () => {
    setup()
    await userEvent.clear(field())
    await userEvent.type(field(), '599.8{Enter}')
    await userEvent.click(more())
    expect(value()).toBe('600')
    expect(more().disabled).toBe(true)
  })

  it('the preview timeline follows: the engine holds the object for the same seconds as its chip', async () => {
    const { store } = setup()
    await userEvent.click(row('SALE'))
    await userEvent.click(more())
    const pause = pauseOf(store) as never
    expect(normalizePauses([pause], 'label')[0]?.ms).toBe(2000)
    expect(normalizePauses([pause], 'photo')[0]?.ms).toBe(1500)
  })

  it('[PBT] any run of +, − and row clicks keeps every hold at 0 or 0.5-600, and chips equal the engine', () => {
    const action = fc.constantFrom('more', 'less', 'photo', 'star', 'sale')
    fc.assert(
      fc.property(fc.array(action, { maxLength: 30 }), (actions) => {
        const { store } = setup()
        for (const a of actions) {
          if (a === 'more') fireEvent.click(more())
          else if (a === 'less') fireEvent.click(less())
          else fireEvent.click(row(a === 'photo' ? 'Photo' : a === 'star' ? 'Star' : 'SALE'))
        }
        const pause = pauseOf(store)
        for (const object of store.getState().document.objects.filter((o) => o.pathId === 'dev-path')) {
          const h = holdFor(pause as never, object.id)
          expect(h === 0 || (h >= 0.5 && h <= 600)).toBe(true)
          expect((normalizePauses([pause as never], object.id)[0]?.ms ?? 0) / 1000).toBe(h)
        }
        const chips = rows().map((r) => r.querySelector('.dm-chip') !== null)
        const holds = store.getState().document.objects.filter((o) => o.pathId === 'dev-path').map((o) => holdFor(pause as never, o.id) > 0)
        expect(chips).toEqual(holds)
        cleanup()
      }),
      { numRuns: 20 },
    )
  })
})

describe('Pause point card: typing the seconds (James, 2026-11-25)', () => {
  it('the number is a field in the Figma box: typing 200 and Enter sets it, as one undo step', async () => {
    const { store } = setup()
    await userEvent.click(row('SALE'))
    await userEvent.clear(field())
    await userEvent.type(field(), '200{Enter}')
    expect(holdFor(pauseOf(store) as never, 'label')).toBe(200)
    expect(holdFor(pauseOf(store) as never, 'photo')).toBe(1.5)
    expect(row('SALE').querySelector('.dm-chip')?.textContent).toBe('200s')
    expect(store.getState().undoStack).toHaveLength(1)
    const css = (await import('../editor.css?raw')).default
    expect(css).toMatch(/\.dm-stepper__value\s*{[^}]*border:\s*1px solid var\(--dm-stone-600\)[^}]*border-radius:\s*6px[^}]*background:\s*#292524/)
  })

  it('takes decimals (0.5 and 0,25), applies on leaving the field, and + and − still step from there', async () => {
    const { store } = setup()
    await userEvent.clear(field())
    await userEvent.type(field(), '0.5')
    expect(store.getState().undoStack).toHaveLength(0) // not yet: only on Enter or leaving
    await userEvent.tab()
    expect(holdFor(pauseOf(store) as never, 'photo')).toBe(0.5)
    await userEvent.clear(field())
    await userEvent.type(field(), '0,25{Enter}')
    expect(value()).toBe('0.25')
    await userEvent.click(more())
    expect(value()).toBe('0.75')
    await userEvent.click(less())
    await userEvent.click(less())
    expect(value()).toBe('0')
    expect(store.getState().undoStack).toHaveLength(5)
  })

  it('0 lets the object pass; above 600 becomes 600; not a number puts the old one back; Escape cancels', async () => {
    const { store } = setup()
    await userEvent.click(row('Star'))
    await userEvent.clear(field())
    await userEvent.type(field(), '0{Enter}')
    expect(pauseOf(store)?.overrides).toEqual({ star: { stops: false } })
    expect(row('Star').className).toContain('dm-pause-row--passes')
    await userEvent.clear(field())
    await userEvent.type(field(), '9999{Enter}')
    expect(value()).toBe('600')
    const steps = store.getState().undoStack.length
    await userEvent.clear(field())
    await userEvent.type(field(), 'abc{Enter}')
    expect(value()).toBe('600')
    await userEvent.clear(field())
    await userEvent.type(field(), '3{Escape}')
    expect(value()).toBe('600')
    await userEvent.tab()
    expect(store.getState().undoStack).toHaveLength(steps)
  })

  it('has no x in the card header any more: the marker on the canvas removes it', () => {
    setup()
    expect(screen.queryByRole('button', { name: /^Remove pause point/ })).toBeNull()
    expect(document.querySelector('.dm-pause__close')).toBeNull()
  })
})