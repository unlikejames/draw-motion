// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import fc from 'fast-check'
import { afterEach, describe, expect, it } from 'vitest'
import { MAX_PATH_NAME, pathName, renamePath } from '../store/documentEdits'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { MotionStack } from './MotionStack'
import { RightPanel } from './panels/RightPanel'
import { makeSampleScene } from './sampleScene'

afterEach(cleanup)

function setup() {
  const store = createEditorStore(makeSampleScene())
  render(
    <EditorStoreProvider store={store}>
      <MotionStack />
      <RightPanel />
    </EditorStoreProvider>,
  )
  return store
}
const rowOf = (n: number) => screen.getAllByRole('listitem')[n - 1] as HTMLElement
const field = () => screen.getByRole('textbox', { name: /^New name for/ }) as HTMLInputElement

describe('renaming a path (James, 2026-11-25)', () => {
  it('double-click the name, type, Enter: the row and the Path panel show the new name; one undo step', async () => {
    const store = setup()
    await userEvent.dblClick(within(rowOf(1)).getByRole('button', { name: 'Path 1' }))
    expect(field().value).toBe('Path 1')
    await userEvent.clear(field())
    await userEvent.type(field(), 'Sneaker runway{Enter}')
    expect(rowOf(1).querySelector('.dm-row__name')?.textContent).toBe('Sneaker runway')
    expect(screen.getByRole('heading', { level: 2, name: 'Sneaker runway' })).toBeTruthy()
    expect(store.getState().document.paths[0]?.name).toBe('Sneaker runway')
    expect(store.getState().undoStack).toHaveLength(1)
    act(() => store.getState().undo())
    expect(rowOf(1).querySelector('.dm-row__name')?.textContent).toBe('Path 1')
  })

  it('leaving the field keeps the name; Escape cancels; F2 also starts renaming', async () => {
    const store = setup()
    fireEvent.keyDown(within(rowOf(2)).getByRole('button', { name: 'Path 2' }), { key: 'F2' })
    await userEvent.clear(field())
    await userEvent.type(field(), 'Price drop')
    await userEvent.tab()
    expect(store.getState().document.paths[1]?.name).toBe('Price drop')
    await userEvent.dblClick(within(rowOf(2)).getByRole('button', { name: 'Price drop' }))
    await userEvent.type(field(), 'zzz{Escape}')
    expect(store.getState().document.paths[1]?.name).toBe('Price drop')
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('an empty name goes back to the number', async () => {
    const store = setup()
    act(() => store.getState().edit(renamePath('dev-path', 'Shoe')))
    await userEvent.dblClick(within(rowOf(1)).getByRole('button', { name: 'Shoe' }))
    await userEvent.clear(field())
    await userEvent.type(field(), '   {Enter}')
    expect(store.getState().document.paths[0]).not.toHaveProperty('name')
    expect(rowOf(1).querySelector('.dm-row__name')?.textContent).toBe('Path 1')
  })
})

describe('renamePath', () => {
  const scene = makeSampleScene()

  it('trims, keeps one line, cuts at 40 letters, and returns the same scene when nothing changes', () => {
    const named = renamePath('dev-path', '  New \n name  ')(scene)
    expect(named.paths[0]?.name).toBe('New name')
    expect(renamePath('dev-path', 'New name')(named)).toBe(named)
    expect(renamePath('dev-path', 'x'.repeat(60))(scene).paths[0]?.name).toHaveLength(MAX_PATH_NAME)
    expect(renamePath('dev-path', 'Path 1')(scene)).toBe(scene) // the default is no name
    expect(renamePath('nope', 'A')(scene)).toBe(scene)
  })

  it('[PBT] the shown name is never empty and never more than 40 letters', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 80 }), (typed) => {
        const next = renamePath('dev-path', typed)(scene)
        const shown = pathName(next.paths[0] as never, 0)
        expect(shown.length).toBeGreaterThan(0)
        expect(shown.length).toBeLessThanOrEqual(MAX_PATH_NAME)
        expect(shown).not.toMatch(/\n/)
      }),
    )
  })
})
