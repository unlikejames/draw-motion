// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makePath } from '../../engine/testHelpers'
import type { Scene } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { RightPanel } from './RightPanel'

afterEach(cleanup)

const path = makePath({ id: 'a', points: [{ x: 10, y: 20 }, { x: 300, y: 400 }] })
const base: Scene = { width: 1080, height: 1920, background: '#FFFFFF', duration: 6, paths: [path], objects: [] }

function setup(scene: Scene = base, onEditWithAI?: () => void) {
  const store = createEditorStore(scene)
  store.getState().selectPath(null)
  render(
    <EditorStoreProvider store={store}>
      <RightPanel onEditWithAI={onEditWithAI} />
    </EditorStoreProvider>,
  )
  return store
}

describe('Scene card (manual controls, Figma 465:11612)', () => {
  it('shows with nothing selected: the scene name, Plays for, Loop, Background', () => {
    setup()
    expect(screen.getByRole('heading', { level: 2, name: 'Scene 1' })).toBeTruthy()
    expect(screen.getByRole('spinbutton', { name: 'Scene length' }).textContent).toBe('6.0 s')
    expect(screen.getByRole('switch', { name: 'Loop' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Colour', checked: true })).toBeTruthy()
    expect(screen.queryByLabelText('Width')).toBeNull()
  })

  it('the length steps by half a second between 3 and 10, one undo step each', () => {
    const store = setup()
    fireEvent.click(screen.getByRole('button', { name: 'More Scene length' }))
    expect(store.getState().document.duration).toBe(6.5)
    store.getState().undo()
    expect(store.getState().document.duration).toBe(6)
  })

  it('Loop turns every path loop on and off', () => {
    const store = setup()
    fireEvent.click(screen.getByRole('switch', { name: 'Loop' }))
    expect(store.getState().document.paths.every((p) => p.motion.loop)).toBe(true)
  })

  it('Gradient keeps the colour, shows two swatches and an angle that steps by 15', () => {
    const store = setup()
    fireEvent.click(screen.getByRole('radio', { name: 'Gradient' }))
    expect(store.getState().document.background).toMatchObject({ kind: 'linear', from: '#FFFFFF', angle: 180 })
    fireEvent.click(screen.getByRole('button', { name: 'More Angle' }))
    expect(store.getState().document.background).toMatchObject({ angle: 195 })
    expect(screen.getByRole('button', { name: 'Background end colour' })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Colour' }))
    expect(store.getState().document.background).toBe('#FFFFFF')
  })

  it('"Change it with AI" opens Edit with AI', () => {
    const open = vi.fn()
    setup(base, open)
    fireEvent.click(screen.getByRole('button', { name: 'Change it with AI' }))
    expect(open).toHaveBeenCalledOnce()
  })
})
