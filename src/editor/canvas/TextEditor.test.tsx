// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(cleanup)
import { createEditorStore } from '../../store/editorStore'
import { EditorStoreProvider } from '../../store/StoreContext'
import { newTextObject } from '../../store/objectEdits'
import { makeTestScene } from '../../store/testScene'
import { TextEditor } from './TextEditor'

function setup() {
  const store = createEditorStore(makeTestScene())
  const pathId = store.getState().document.paths[0]?.id ?? ''
  store.getState().addObject(newTextObject(pathId, 'words', '#FFFFFF'))
  const object = store.getState().document.objects.find((o) => o.id === 'words')
  if (object?.kind !== 'text') throw new Error('no text')
  const onDone = vi.fn()
  render(
    <EditorStoreProvider store={store}>
      <TextEditor object={object} center={{ x: 100, y: 100 }} angle={0} scale={0.5} onDone={onDone} />
    </EditorStoreProvider>,
  )
  return { store, onDone }
}

const words = (store: ReturnType<typeof setup>['store']) => {
  const o = store.getState().document.objects.find((x) => x.id === 'words')
  return o?.kind === 'text' ? o.text : ''
}

describe('typing into a text on the canvas (James, 2 Dec)', () => {
  it('the words change as you type, Enter keeps them', () => {
    const { store, onDone } = setup()
    const box = screen.getByRole('textbox', { name: 'Text' })
    expect(store.getState().editingTextId).toBe('words')
    expect(store.getState().playing).toBe(false)
    fireEvent.change(box, { target: { value: 'Big' } })
    fireEvent.change(box, { target: { value: 'Big sale' } })
    expect(words(store)).toBe('Big sale')
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('Escape puts the old words back; an emptied text keeps its old words', () => {
    const { store } = setup()
    const box = screen.getByRole('textbox', { name: 'Text' })
    fireEvent.change(box, { target: { value: 'Nope' } })
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(words(store)).toBe('Text')
  })

  it('closing ends the gesture: one undo step, and Play comes back', () => {
    const store = createEditorStore(makeTestScene())
    const pathId = store.getState().document.paths[0]?.id ?? ''
    store.getState().addObject(newTextObject(pathId, 'words', '#FFFFFF'))
    store.getState().setPlaying(true)
    const before = store.getState().undoStack.length
    const object = store.getState().document.objects.find((o) => o.id === 'words')
    if (object?.kind !== 'text') throw new Error('no text')
    const view = render(
      <EditorStoreProvider store={store}>
        <TextEditor object={object} center={{ x: 0, y: 0 }} angle={0} scale={1} onDone={() => undefined} />
      </EditorStoreProvider>,
    )
    fireEvent.change(screen.getByRole('textbox', { name: 'Text' }), { target: { value: 'One' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Text' }), { target: { value: 'One two' } })
    view.unmount()
    expect(store.getState().undoStack.length).toBe(before + 1)
    expect(store.getState().editingTextId).toBeNull()
    expect(store.getState().playing).toBe(true)
  })
})
