// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makePath } from '../../engine/testHelpers'
import type { MotionObject, Scene } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import editorCss from '../editor.css?raw'
import { ImageLibrary, ImageLibraryProvider } from '../imageLibrary'
import { RightPanel } from './RightPanel'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const photo: MotionObject = { id: 'ph', pathId: 'a', kind: 'image', imageId: 'img', width: 200, height: 100, name: 'Shoe' }
const star: MotionObject = { id: 'st', pathId: 'a', kind: 'shape', shape: 'star', size: 80, fill: '#000' }
const base: Scene = { width: 1080, height: 1920, background: '#fff', paths: [makePath({ id: 'a', motion: { faceDirection: true } })], objects: [photo, star] }

function setup(select = 'ph') {
  const store = createEditorStore(base)
  store.getState().selectObject(select)
  const library = new ImageLibrary(() => Promise.resolve({ width: 10, height: 10 } as unknown as ImageBitmap))
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
  render(
    <ImageLibraryProvider library={library}>
      <EditorStoreProvider store={store}>
        <RightPanel />
      </EditorStoreProvider>
    </ImageLibraryProvider>,
  )
  return store
}
const rule = (sel: string) => new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*{([^}]*)}`).exec(editorCss)?.[1] ?? ''

describe('Image card (Figma 272:2511)', () => {
  it('shows "‹ Path 1" above the card, the name as title, Replace Image, Turn with the path, Remove from path; nothing else', () => {
    setup()
    expect(screen.getByRole('button', { name: 'Back to Path 1' }).textContent).toBe('Path 1')
    expect(screen.getByRole('heading', { level: 2, name: 'Shoe' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Replace Image' })).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Turn with the path' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('Faces the way it moves')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Remove from path' })).toBeTruthy()
    for (const gone of [/Width/, /Height/, /Rotate/, /More options/]) expect(screen.queryByText(gone)).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Objects' })).toBeNull() // the Path panel is replaced
  })

  it('"‹ Path 1" goes back to the Path panel', () => {
    const store = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Back to Path 1' }))
    expect(store.getState().selectedObjectId).toBeNull()
    expect(store.getState().selectedPathId).toBe('a')
    expect(screen.getByRole('heading', { name: 'Objects' })).toBeTruthy()
  })

  it('Turn with the path switches per object, one undo step', () => {
    const store = setup()
    fireEvent.click(screen.getByRole('switch', { name: 'Turn with the path' }))
    expect(store.getState().document.objects[0]?.faceDirection).toBe(false)
    expect(store.getState().document.objects[1]?.faceDirection).toBeUndefined()
    expect(screen.getByRole('switch', { name: 'Turn with the path' }).getAttribute('aria-checked')).toBe('false')
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('Remove from path removes it (one undo step) and shows the Path panel', () => {
    const store = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Remove from path' }))
    expect(store.getState().document.objects.map((o) => o.id)).toEqual(['st'])
    expect(screen.getByRole('heading', { name: 'Objects' })).toBeTruthy()
    act(() => store.getState().undo())
    expect(store.getState().document).toEqual(base)
  })

  it('Replace Image swaps the picture and renames it after the file', async () => {
    const store = setup()
    const input = screen.getByLabelText('Choose a new picture for Shoe') as HTMLInputElement
    const open = vi.spyOn(input, 'click')
    fireEvent.click(screen.getByRole('button', { name: 'Replace Image' }))
    expect(open).toHaveBeenCalled()
    fireEvent.change(input, { target: { files: [new File(['x'], 'red-boot.png', { type: 'image/png' })] } })
    await waitFor(() => expect(store.getState().document.objects[0]).toMatchObject({ name: 'Red boot' }))
    const swapped = store.getState().document.objects[0]
    expect(swapped?.kind === 'image' ? swapped.imageId : 'img').not.toBe('img')
  })

  it('double-click renames it: Enter keeps, Escape cancels, empty goes back to the automatic name', () => {
    const store = setup()
    fireEvent.doubleClick(screen.getByRole('heading', { name: 'Shoe' }))
    const field = screen.getByLabelText('New name for Shoe') as HTMLInputElement
    fireEvent.change(field, { target: { value: '  Orange   sneaker ' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    fireEvent.blur(field)
    expect(store.getState().document.objects[0]?.name).toBe('Orange sneaker')
    expect(store.getState().undoStack).toHaveLength(1)
    fireEvent.keyDown(screen.getByRole('heading', { name: 'Orange sneaker' }), { key: 'F2' })
    fireEvent.keyDown(screen.getByLabelText('New name for Orange sneaker'), { key: 'Escape' })
    expect(store.getState().document.objects[0]?.name).toBe('Orange sneaker')
    fireEvent.doubleClick(screen.getByRole('heading', { name: 'Orange sneaker' }))
    const again = screen.getByLabelText('New name for Orange sneaker')
    fireEvent.change(again, { target: { value: '   ' } })
    fireEvent.blur(again)
    expect(screen.getByRole('heading', { name: 'Photo' })).toBeTruthy()
  })

  it('a shape or text keeps the Path panel until its card is built (task 9)', () => {
    setup('st')
    expect(screen.getByRole('heading', { name: 'Objects' })).toBeTruthy()
  })

  it('has the Figma sizes and colours', () => {
    expect(rule('.dm-objpanel')).toMatch(/gap:\s*8px/)
    const back = rule('.dm-backbtn')
    expect(back).toMatch(/padding:\s*10px 12px/)
    expect(back).toMatch(/border-radius:\s*12px/)
    expect(back).toMatch(/font:\s*600 14px/)
    expect(rule('.dm-objcard')).toMatch(/background:\s*#565252/)
    expect(rule('.dm-objcard')).toMatch(/border-radius:\s*20px/)
    const body = rule('.dm-objcard__body')
    expect(body).toMatch(/padding:\s*12px/)
    expect(body).toMatch(/border-radius:\s*18px/)
    expect(rule('.dm-objcard__title')).toMatch(/font:\s*800 18px\/28px/)
    expect(rule('.dm-objcard__replace')).toMatch(/background:\s*#d6d3d1/)
    expect(rule('.dm-objcard__switch')).toMatch(/height:\s*44px/)
    expect(rule('.dm-objcard__foot')).toMatch(/padding:\s*16px 12px/)
    const remove = rule('.dm-objcard__remove')
    expect(remove).toMatch(/background:\s*#fca5a5/)
    expect(remove).toMatch(/color:\s*#7f1d1d/)
  })
})
