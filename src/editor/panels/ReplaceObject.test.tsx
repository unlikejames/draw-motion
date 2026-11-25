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
import { canReplace } from './ObjectTile'

afterEach(cleanup)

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

const photoTile = () => screen.getByRole('listitem', { name: 'Photo' })
const objectIds = (store: ReturnType<typeof createEditorStore>) => store.getState().document.objects.filter((o) => o.pathId === 'dev-path').map((o) => o.id)
const pngFile = () => new File(['x'], 'shoe.png', { type: 'image/png' })

describe('the replace overlay (Figma 193:18316)', () => {
  it('has the Figma look: 50% #15121E over the tile, radius 8, padding 10; a 16px button, radius 2, #3730A3, white 11px medium text', () => {
    const overlay = /\.dm-tile__hover\s*{([^}]*)}/.exec(css)?.[1] ?? ''
    expect(overlay).toMatch(/background:\s*rgb\(21 18 30 \/ 50%\)/)
    expect(overlay).toMatch(/border-radius:\s*8px/)
    expect(overlay).toMatch(/padding:\s*10px/)
    expect(overlay).toMatch(/inset:\s*0/)
    const button = /\.dm-tile__replace\s*{([^}]*)}/.exec(css)?.[1] ?? ''
    expect(button).toMatch(/height:\s*16px/)
    expect(button).toMatch(/width:\s*100%/)
    expect(button).toMatch(/border-radius:\s*2px/)
    expect(button).toMatch(/padding:\s*0 4px/)
    expect(button).toMatch(/border:\s*1px solid var\(--dm-accent\)/)
    expect(button).toMatch(/background:\s*#3730a3/i)
    expect(button).toMatch(/font:\s*500 11px\/20px/)
    expect(css).toMatch(/--dm-accent:\s*#6366f1/i)
  })

  it('"Hover on button": the button is #4F46E5 when the pointer is on it', () => {
    expect(/\.dm-tile__replace:hover\s*{([^}]*)}/.exec(css)?.[1]).toMatch(/background:\s*#4f46e5/i)
  })

  it('shows on hover and on keyboard focus only, and the remove mark stays above it', () => {
    expect(css).toMatch(/\.dm-tile:hover \.dm-tile__hover,\s*\.dm-tile:focus-within \.dm-tile__hover\s*{[^}]*opacity:\s*1/)
    expect(/\.dm-tile__hover\s*{([^}]*)}/.exec(css)?.[1]).toMatch(/opacity:\s*0/)
    const z = (sel: string) => Number(new RegExp(`\\n${sel.replace('.', '\\.')}\\s*{[^}]*z-index:\\s*(\\d+)`).exec(css)?.[1])
    expect(z('.dm-tile__remove')).toBeGreaterThan(z('.dm-tile__hover'))
  })

  it('the 16px button has a click area of at least 24px (WCAG 2.2 AA), so the rest of the tile selects the object', () => {
    expect(css).toMatch(/\.dm-tile__replace::after\s*{[^}]*inset:\s*calc\(-4px\s*-\s*var\(--dm-hit-extra\)\) calc\(-3px\s*-\s*var\(--dm-hit-extra\)\)/)
    expect(16 + 4 * 2).toBeGreaterThanOrEqual(24)
  })

  it('a picture tile has the overlay and the button the screen reader can find', () => {
    setup()
    expect(within(photoTile()).getByRole('button', { name: 'Replace the picture of Photo' }).textContent).toBe('replace')
  })

  it('a shape or a word has no overlay (there is no picture to swap)', () => {
    setup()
    for (const name of ['Star', 'SALE']) {
      expect(photoTile()).not.toBe(screen.getByRole('listitem', { name }))
      expect(within(screen.getByRole('listitem', { name })).queryByText('replace')).toBeNull()
    }
    const scene = makeSampleScene()
    expect(scene.objects.filter((o) => o.pathId === 'dev-path').map(canReplace)).toEqual([true, false, false])
  })
})

describe('replacing a picture', () => {
  it('the replace button opens the file picker, which only offers pictures', () => {
    setup()
    const input = within(photoTile()).getByLabelText('Choose a new picture for Photo') as HTMLInputElement
    expect(input.type).toBe('file')
    expect(input.accept).toBe('image/*')
    const click = vi.spyOn(input, 'click')
    fireEvent.click(within(photoTile()).getByRole('button', { name: 'Replace the picture of Photo' }))
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('a chosen picture swaps in: same place in the train, same settings, one undo step; nothing is uploaded', async () => {
    const { store, library } = setup()
    const before = store.getState().document.objects.find((o) => o.id === 'photo')
    const order = objectIds(store)
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const urls = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-shoe')
    fireEvent.change(within(photoTile()).getByLabelText('Choose a new picture for Photo'), { target: { files: [pngFile()] } })
    await waitFor(() => expect(store.getState().undoStack).toHaveLength(1))
    const after = store.getState().document.objects.find((o) => o.id === 'photo')
    expect(after?.kind).toBe('image')
    if (before?.kind === 'image' && after?.kind === 'image') {
      expect(after.imageId).not.toBe(before.imageId)
      expect(after.imageId).toBe('picture-1')
      expect({ ...after, imageId: '' }).toEqual({ ...before, imageId: '', name: 'Shoe' }) // id, path, width and height are untouched; named after the file
      expect(screen.getByRole('listitem', { name: 'Shoe' })).toBeTruthy()
    }
    expect(objectIds(store)).toEqual(order)
    expect(library.store.has('picture-1')).toBe(true)
    expect(library.urlFor('picture-1')).toBe('blob:local-shoe')
    expect(fetchSpy).not.toHaveBeenCalled()
    urls.mockRestore()
    vi.unstubAllGlobals()
    act(() => store.getState().undo())
    expect(store.getState().document.objects.find((o) => o.id === 'photo')).toEqual(before)
  })

  it('the tile shows the new picture', async () => {
    setup()
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-shoe')
    fireEvent.change(within(photoTile()).getByLabelText('Choose a new picture for Photo'), { target: { files: [pngFile()] } })
    await waitFor(() => expect(screen.getByRole('listitem', { name: 'Shoe' }).querySelector('img.dm-tile__picture')?.getAttribute('src')).toBe('blob:local-shoe'))
    expect(within(screen.getByRole('listitem', { name: 'Shoe' })).getByRole('status').textContent).toContain('new picture')
  })

  it('a file that is not a picture changes nothing and says so', async () => {
    const { store } = setup()
    fireEvent.change(within(photoTile()).getByLabelText('Choose a new picture for Photo'), { target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] } })
    await waitFor(() => expect(within(photoTile()).getByRole('status').textContent).toContain('not a picture'))
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('choosing nothing (cancel) changes nothing', () => {
    const { store } = setup()
    fireEvent.change(within(photoTile()).getByLabelText('Choose a new picture for Photo'), { target: { files: [] } })
    expect(store.getState().undoStack).toHaveLength(0)
  })

  it('the same file can be chosen twice in a row (the field is reset)', async () => {
    const { store } = setup()
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:a')
    const input = (name: string) => within(screen.getByRole('listitem', { name })).getByLabelText(`Choose a new picture for ${name}`) as HTMLInputElement
    fireEvent.change(input('Photo'), { target: { files: [pngFile()] } })
    await waitFor(() => expect(store.getState().undoStack).toHaveLength(1))
    expect(input('Shoe').value).toBe('')
    fireEvent.change(input('Shoe'), { target: { files: [pngFile()] } })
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
