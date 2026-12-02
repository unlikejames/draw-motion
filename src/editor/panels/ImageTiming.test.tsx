// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { makePath } from '../../engine/testHelpers'
import type { MotionObject, Scene } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { ImageLibrary, ImageLibraryProvider } from '../imageLibrary'
import { RightPanel } from './RightPanel'

afterEach(cleanup)

const photo: MotionObject = { id: 'ph', pathId: 'a', kind: 'image', imageId: 'i', width: 200, height: 100, name: 'Sneaker', look: { startAt: 0.4, endAt: 2.6, enter: 'wipe-up', enterDuration: 0.35 } }
const scene: Scene = { width: 1080, height: 1920, background: '#fff', duration: 6, paths: [makePath({ id: 'a' })], objects: [photo] }

function setup() {
  const store = createEditorStore(scene)
  store.getState().selectObject('ph')
  render(
    <ImageLibraryProvider library={new ImageLibrary(() => Promise.resolve({ width: 1, height: 1 } as unknown as ImageBitmap))}>
      <EditorStoreProvider store={store}>
        <RightPanel />
      </EditorStoreProvider>
    </ImageLibraryProvider>,
  )
  return store
}
const look = (s: ReturnType<typeof setup>) => s.getState().document.objects[0]!.look

describe('Image card: On screen, Appear, Leave, While it moves', () => {
  it('shows the range and the AI choices', () => {
    setup()
    expect(screen.getByText('0.4s – 2.6s')).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Wipe', checked: true })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Smooth', checked: true })).toBeTruthy() // 0.35 shows as Smooth
    // Out is its own tab of Animation (James, 2026-12-02)
    fireEvent.click(screen.getByRole('radio', { name: 'Out' }))
    expect(screen.getByRole('radio', { name: 'Stays', checked: true })).toBeTruthy()
  })

  it('a pick changes the look in one undo step, and the wipe direction is kept', () => {
    const s = setup()
    fireEvent.click(screen.getAllByRole('radio', { name: 'Pop' })[0]!)
    expect(look(s)?.enter).toBe('pop')
    fireEvent.click(screen.getAllByRole('radio', { name: 'Slow' })[0]!)
    expect(look(s)?.enterDuration).toBe(0.8)
    s.getState().undo()
    expect(look(s)?.enterDuration).toBe(0.35) // only the Takes change went
    fireEvent.click(screen.getAllByRole('radio', { name: 'Wipe' })[0]!)
    expect(look(s)?.enter).toBe('wipe-left')
  })

  it('Takes is hidden for Stays, and Leave can be set', () => {
    setup()
    fireEvent.click(screen.getByRole('radio', { name: 'Out' }))
    expect(screen.queryByRole('radiogroup', { name: 'Out takes' })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Fade' }))
    expect(screen.getByRole('radiogroup', { name: 'Out takes' })).toBeTruthy()
  })

  it('steppers change size and opacity in 5% steps', () => {
    const s = setup()
    fireEvent.click(screen.getByRole('button', { name: 'More Size at the end' }))
    fireEvent.click(screen.getByRole('button', { name: 'Less Opacity at the start' }))
    expect(look(s)?.scaleTo).toBe(1.05)
    expect(look(s)?.opacityFrom).toBe(0.95)
  })

  it('a handle drag by keyboard moves the start by 0.1 s', () => {
    const s = setup()
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Appears at' }), { key: 'ArrowRight' })
    expect(look(s)?.startAt).toBe(0.5)
  })
})
