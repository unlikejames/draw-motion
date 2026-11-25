// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makePath } from '../../engine/testHelpers'
import type { MotionObject, Scene } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { ImageLibrary, ImageLibraryProvider } from '../imageLibrary'
import { FULL_TIP, TOO_BIG, WRONG_FILE, fileProblem } from './AddTiles'
import { RightPanel } from './RightPanel'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const shape = (id: string): MotionObject => ({ id, pathId: 'a', kind: 'shape', shape: 'circle', size: 80, fill: '#000', name: `Dot ${id}` })
const base: Scene = { width: 1080, height: 1920, background: '#fff', paths: [makePath({ id: 'a' })], objects: [shape('x')] }

function setup(scene: Scene = base) {
  const store = createEditorStore(scene)
  const library = new ImageLibrary(() => Promise.resolve({ width: 400, height: 200 } as unknown as ImageBitmap))
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test')
  render(
    <ImageLibraryProvider library={library}>
      <EditorStoreProvider store={store}>
        <RightPanel />
      </EditorStoreProvider>
    </ImageLibraryProvider>,
  )
  return store
}
const tray = () => within(screen.getByRole('list', { name: /Add an object/ }))
const add = (name: string) => tray().getByRole('button', { name: new RegExp(`^${name}$`) })
const picker = () => screen.getByLabelText('Choose a picture to add') as HTMLInputElement

describe('add tiles (Figma 262:3972)', () => {
  it('Shape adds a blue square at the end of the train, selected, in one undo step', () => {
    const store = setup()
    fireEvent.click(add('Shape'))
    const s = store.getState()
    const added = s.document.objects.at(-1)
    expect(added).toMatchObject({ pathId: 'a', kind: 'shape', shape: 'square', fill: '#6366F1', name: 'Square' })
    expect(s.selectedObjectId).toBe(added?.id)
    expect(s.undoStack).toHaveLength(1)
    expect(tray().getByRole('listitem', { name: 'Square' })).toBeTruthy()
    act(() => store.getState().undo())
    expect(store.getState().document).toEqual(base)
  })

  it('Text adds "Text", bold, white, 48', () => {
    const store = setup()
    fireEvent.click(add('Text'))
    expect(store.getState().document.objects.at(-1)).toMatchObject({ kind: 'text', text: 'Text', fontWeight: 700, fill: '#FFFFFF', fontSize: 48 })
  })

  it('Image opens the file picker; a picture is added at its proportions, named from its file', async () => {
    const store = setup()
    const open = vi.spyOn(picker(), 'click')
    fireEvent.click(add('Image'))
    expect(open).toHaveBeenCalled()
    expect(picker().accept).toBe('image/png,image/jpeg,image/webp,image/svg+xml')
    const file = new File(['x'], 'sneaker-orange.png', { type: 'image/png' })
    fireEvent.change(picker(), { target: { files: [file] } })
    await waitFor(() => expect(store.getState().document.objects).toHaveLength(2))
    expect(store.getState().document.objects.at(-1)).toMatchObject({ kind: 'image', width: 270, height: 135, name: 'Sneaker orange' })
    expect(store.getState().selectedObjectId).toBe(store.getState().document.objects.at(-1)?.id)
  })

  it('a wrong or too big file is not added and a toast says why', async () => {
    const store = setup()
    fireEvent.change(picker(), { target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] } })
    expect(store.getState().toast?.text).toBe(WRONG_FILE)
    expect(store.getState().document).toBe(base)
    expect(fileProblem({ type: 'image/png', size: 21 * 1024 * 1024 })).toBe(TOO_BIG)
    expect(fileProblem({ type: 'image/gif', size: 10 })).toBe(WRONG_FILE)
    expect(fileProblem({ type: 'image/webp', size: 10 })).toBeNull()
  })

  it('the x removes its object in one undo step', () => {
    const store = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Dot x' }))
    expect(store.getState().document.objects).toEqual([])
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('a full path (12) turns the add tiles off and says why', () => {
    const store = setup({ ...base, objects: Array.from({ length: 12 }, (_, i) => shape(`o${i}`)) })
    for (const name of ['Image', 'Shape', 'Text']) {
      expect(add(name).getAttribute('aria-disabled')).toBe('true')
      expect(add(name).getAttribute('title')).toBe(FULL_TIP)
    }
    fireEvent.click(add('Shape'))
    expect(store.getState().document.objects).toHaveLength(12)
    expect(store.getState().undoStack).toHaveLength(0)
  })
})

describe('light colours on the white tile', () => {
  it('white and cream get a thin outline; dark colours and odd values do not', async () => {
    const { isLight } = await import('./ObjectPicture')
    expect(isLight('#FFFFFF')).toBe(true)
    expect(isLight('#fff')).toBe(true)
    expect(isLight('#EFE9E1')).toBe(true)
    expect(isLight('#6366F1')).toBe(false)
    expect(isLight('#000')).toBe(false)
    expect(isLight('linear-gradient(red, blue)')).toBe(false)
  })
})
