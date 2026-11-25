// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, describe, expect, it, vi } from 'vitest'
import css from '../editor.css?raw'
import { ImageLibrary, ImageLibraryProvider } from '../imageLibrary'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { replaceObjectImage } from '../../store/documentEdits'
import { makeTestScene } from '../../store/testScene'
import { makeSampleScene } from '../sampleScene'
import { RightPanel } from './RightPanel'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const fakeBitmap = async () => ({ width: 40, height: 30 }) as never
function setup() {
  const store = createEditorStore(makeSampleScene())
  const library = new ImageLibrary(fakeBitmap)
  render(
    <EditorStoreProvider store={store}>
      <ImageLibraryProvider library={library}>
        <RightPanel />
      </ImageLibraryProvider>
    </EditorStoreProvider>,
  )
  return { store, library }
}

const objectIds = (store: ReturnType<typeof createEditorStore>) => store.getState().document.objects.filter((o) => o.pathId === 'dev-path').map((o) => o.id)
const pngFile = () => new File(['x'], 'shoe.png', { type: 'image/png' })
/** Opens the photo's Image card from its tile. */
const openPhotoCard = () => fireEvent.click(screen.getByRole('button', { name: 'Select Photo' }))
const picker = (name: string) => screen.getByLabelText(`Choose a new picture for ${name}`) as HTMLInputElement

describe('object tiles (James, 2026-11-25: no replace on the tile)', () => {
  it('a picture tile has no "replace" label or overlay; only the select area and the x', () => {
    setup()
    const tile = screen.getByRole('listitem', { name: 'Photo' })
    expect(within(tile).queryByText('replace')).toBeNull()
    expect(within(tile).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Select Photo', 'Remove Photo'])
    expect(css).not.toMatch(/\.dm-tile__hover|\.dm-tile__replace/)
  })

  it('a click anywhere on a tile selects that object and opens its card', () => {
    const { store } = setup()
    for (const [name, id] of [['Photo', 'photo'], ['Star', 'star']] as const) {
      act(() => store.getState().selectPath('dev-path'))
      fireEvent.click(screen.getByRole('button', { name: `Select ${name}` }))
      expect(store.getState().selectedObjectId).toBe(id)
      expect(screen.getByRole('button', { name: 'Back to Path 1' })).toBeTruthy()
    }
    // the select area fills the tile
    expect(/\.dm-tile__select\s*{([^}]*)}/.exec(css)?.[1]).toMatch(/inset:\s*0/)
  })

  it('the x still removes the object, in one undo step', () => {
    const { store } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Star' }))
    expect(objectIds(store)).not.toContain('star')
    expect(store.getState().undoStack).toHaveLength(1)
  })
})

describe('replacing a picture: only through "Replace Image" in the Image card', () => {
  it('"Replace Image" opens the file picker, which only offers pictures', () => {
    setup()
    openPhotoCard()
    const input = picker('Photo')
    expect(input.type).toBe('file')
    expect(input.accept).toBe('image/*')
    const click = vi.spyOn(input, 'click')
    fireEvent.click(screen.getByRole('button', { name: 'Replace Image' }))
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('a chosen picture swaps in: same place in the train, same settings, one undo step; nothing is uploaded', async () => {
    const { store, library } = setup()
    openPhotoCard()
    const before = store.getState().document.objects.find((o) => o.id === 'photo')
    const order = objectIds(store)
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-shoe')
    fireEvent.change(picker('Photo'), { target: { files: [pngFile()] } })
    await waitFor(() => expect(store.getState().undoStack).toHaveLength(1))
    const after = store.getState().document.objects.find((o) => o.id === 'photo')
    expect(after?.kind).toBe('image')
    if (before?.kind === 'image' && after?.kind === 'image') {
      expect(after.imageId).toBe('picture-1')
      expect({ ...after, imageId: '' }).toEqual({ ...before, imageId: '', name: 'Shoe' }) // id, path and size untouched; named after the file
    }
    expect(screen.getByRole('heading', { level: 2, name: 'Shoe' })).toBeTruthy()
    expect(objectIds(store)).toEqual(order)
    expect(library.urlFor('picture-1')).toBe('blob:local-shoe')
    expect(fetchSpy).not.toHaveBeenCalled()
    act(() => store.getState().undo())
    expect(store.getState().document.objects.find((o) => o.id === 'photo')).toEqual(before)
  })

  it('the tile shows the new picture', async () => {
    const { store } = setup()
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-shoe')
    openPhotoCard()
    fireEvent.change(picker('Photo'), { target: { files: [pngFile()] } })
    await waitFor(() => expect(store.getState().undoStack).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: 'Back to Path 1' }))
    expect(screen.getByRole('listitem', { name: 'Shoe' }).querySelector('img.dm-tile__picture')?.getAttribute('src')).toBe('blob:local-shoe')
  })

  it('a file that is not a picture changes nothing and says so', async () => {
    const { store } = setup()
    openPhotoCard()
    fireEvent.change(picker('Photo'), { target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] } })
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('not a picture'))
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('choosing nothing (cancel) changes nothing', () => {
    const { store } = setup()
    openPhotoCard()
    fireEvent.change(picker('Photo'), { target: { files: [] } })
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('the same file can be chosen twice in a row (the field is reset)', async () => {
    const { store } = setup()
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:a')
    openPhotoCard()
    fireEvent.change(picker('Photo'), { target: { files: [pngFile()] } })
    await waitFor(() => expect(store.getState().undoStack).toHaveLength(1))
    expect(picker('Shoe').value).toBe('')
    fireEvent.change(picker('Shoe'), { target: { files: [pngFile()] } })
    await waitFor(() => expect(store.getState().undoStack).toHaveLength(2))
  })
})

describe('replaceObjectImage', () => {
  it('does nothing for an object that is not a picture, an unknown id, or the same picture', () => {
    const scene = makeSampleScene()
    expect(replaceObjectImage('star', 'x')(scene)).toBe(scene)
    expect(replaceObjectImage('zz', 'x')(scene)).toBe(scene)
    const photo = scene.objects.find((o) => o.id === 'photo')
    expect(replaceObjectImage('photo', photo?.kind === 'image' ? photo.imageId : '')(scene)).toBe(scene)
    expect(replaceObjectImage('photo', 'x')(makeTestScene())).toEqual(makeTestScene())
  })

  it('[PBT] any run of replacements keeps every object in its place with the same settings; only the picture ids change', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.constantFrom('photo', 'star', 'label', 'nope'), fc.string({ minLength: 1, maxLength: 6 })), { maxLength: 20 }), (swaps) => {
        const start = makeSampleScene()
        let scene = start
        for (const [id, img] of swaps) scene = replaceObjectImage(id, img)(scene)
        expect(scene.objects.map((o) => o.id)).toEqual(start.objects.map((o) => o.id))
        expect(scene.objects.map((o) => o.pathId)).toEqual(start.objects.map((o) => o.pathId))
        expect(scene.paths).toBe(start.paths)
        scene.objects.forEach((o, k) => {
          const was = start.objects[k]
          if (!was) return
          if (was.kind === 'image' && o.kind === 'image') expect({ ...o, imageId: '' }).toEqual({ ...was, imageId: '' })
          else expect(o).toBe(was)
        })
      }),
    )
  })
})
