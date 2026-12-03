// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makePath } from '../engine/testHelpers'
import type { MotionObject, Scene } from '../render/scene'
import { createFakeCtx } from '../render/testCtx'
import { EditorStoreProvider } from '../store/StoreContext'
import { createEditorStore } from '../store/editorStore'
import { buildTemplate } from '../templates/templates'
import { Editor } from './Editor'
import { hasMotion } from './playback'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const star: MotionObject = { id: 'st', pathId: 'p1', kind: 'shape', shape: 'star', size: 80, fill: '#000000' }
const blank = (over: Partial<Scene> = {}): Scene => ({ width: 1080, height: 1920, background: '#FFFFFF', paths: [], objects: [], ...over })
const withPath = (): Scene => blank({ paths: [makePath({ id: 'p1' })] })

function setup(scene: Scene) {
  const store = createEditorStore(scene)
  render(
    <EditorStoreProvider store={store}>
      <Editor loadImages={() => Promise.resolve()} />
    </EditorStoreProvider>,
  )
  return store
}
const playButton = () => document.querySelector('.dm-play') as HTMLButtonElement
const readout = () => document.querySelector('.dm-readout') as HTMLElement

describe('playback only runs when something rides a path', () => {
  it('hasMotion: needs an object on a path that exists', () => {
    expect(hasMotion(blank())).toBe(false)
    expect(hasMotion(withPath())).toBe(false)
    expect(hasMotion({ ...withPath(), objects: [star] })).toBe(true)
    expect(hasMotion({ ...withPath(), objects: [{ ...star, pathId: 'gone' }] })).toBe(false)
  })

  it('a blank canvas is idle: Play, no dot, 00:00, and the webs do not turn', () => {
    setup(blank())
    expect(playButton().getAttribute('aria-label')).toBe('Play')
    expect(readout().querySelector('.dm-readout__dot')).toBeNull()
    expect(readout().textContent?.startsWith('00:00')).toBe(true)
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull()
  })

  it('paths with no objects are idle too, even though the Play state is on', () => {
    const store = setup(withPath())
    expect(store.getState().playing).toBe(true)
    expect(playButton().getAttribute('aria-label')).toBe('Play')
    expect(readout().querySelector('.dm-readout__dot')).toBeNull()
  })

  it('pressing Play on an empty scene does nothing visible', () => {
    setup(withPath())
    fireEvent.click(playButton())
    expect(playButton().getAttribute('aria-label')).toBe('Play')
    expect(readout().querySelector('.dm-readout__dot')).toBeNull()
  })

  it('the first object on a path starts playback by itself', () => {
    const store = setup(withPath())
    act(() => store.getState().setPlaying(false))
    act(() => store.getState().addObject(star))
    expect(store.getState().playing).toBe(true)
    expect(playButton().getAttribute('aria-label')).toBe('Pause')
    expect(readout().querySelector('.dm-readout__dot')).toBeTruthy()
  })

  it('a second object does not restart a scene the person paused', () => {
    const store = setup({ ...withPath(), objects: [star] })
    fireEvent.click(playButton())
    expect(playButton().getAttribute('aria-label')).toBe('Play')
    act(() => store.getState().addObject({ ...star, id: 'st2' }))
    expect(playButton().getAttribute('aria-label')).toBe('Play')
  })

  it('removing the last object stops playback and the bar goes idle; removing one of two does not', () => {
    const store = setup({ ...withPath(), objects: [star, { ...star, id: 'st2' }] })
    expect(playButton().getAttribute('aria-label')).toBe('Pause')
    act(() => store.getState().removeObject('st2'))
    expect(playButton().getAttribute('aria-label')).toBe('Pause')
    act(() => store.getState().removeObject('st'))
    expect(store.getState().playing).toBe(false)
    expect(playButton().getAttribute('aria-label')).toBe('Play')
    expect(readout().querySelector('.dm-readout__dot')).toBeNull()
    expect(readout().textContent?.startsWith('00:00')).toBe(true)
  })

  it('templates still play at once, and one opened paused stays paused', () => {
    const t = setup(buildTemplate('product-reveal', 'reel'))
    expect(playButton().getAttribute('aria-label')).toBe('Pause')
    cleanup()
    const paused = createEditorStore(buildTemplate('product-reveal', 'reel'))
    paused.getState().setPlaying(false)
    render(
      <EditorStoreProvider store={paused}>
        <Editor loadImages={() => Promise.resolve()} />
      </EditorStoreProvider>,
    )
    expect(playButton().getAttribute('aria-label')).toBe('Play')
    expect(t.getState().document.objects.length).toBeGreaterThan(0)
  })

  it('Play and Pause still work with objects on a path', () => {
    setup({ ...withPath(), objects: [star] })
    fireEvent.click(playButton())
    expect(playButton().getAttribute('aria-label')).toBe('Play')
    fireEvent.click(playButton())
    expect(playButton().getAttribute('aria-label')).toBe('Pause')
  })
})

describe('Play from start (the round arrow left of Play, Figma 608:13859, James 3 Dec)', () => {
  const restart = () => screen.getByRole('button', { name: 'Play from start' }) as HTMLButtonElement
  it('sits just before Play, with a tooltip naming Home and \\ as its keys', () => {
    setup({ ...withPath(), objects: [star] })
    const buttons = [...document.querySelectorAll('.dm-bottombar button')].map((b) => b.getAttribute('aria-label') ?? b.textContent)
    expect(buttons).toEqual(['Create new scene', 'Play from start', 'Pause'])
    expect(restart().getAttribute('aria-keyshortcuts')).toBe('Home Backslash')
    const tip = document.getElementById('dm-tip-play-from-start')
    expect(tip?.textContent).toBe('Play from start Home \\')
    expect([...(tip?.querySelectorAll('kbd') ?? [])].map((k) => k.textContent)).toEqual(['Home', '\\'])
  })

  it('nothing to play: it rests disabled', () => {
    setup(withPath())
    expect(restart().disabled).toBe(true)
  })

  it('paused halfway: it goes back to 00:00 and plays; Home and \\ do the same', () => {
    const store = setup({ ...withPath(), objects: [star] })
    store.getState().setPlaying(false)
    fireEvent.click(restart())
    expect(store.getState().playing).toBe(true)
    expect(readout().textContent?.startsWith('00:00')).toBe(true)
    for (const key of ['Home', '\\']) {
      store.getState().setPlaying(false)
      fireEvent.keyDown(window, { key })
      expect(store.getState().playing).toBe(true)
    }
    // not while typing, and not with Cmd or Ctrl
    store.getState().setPlaying(false)
    fireEvent.keyDown(window, { key: 'Home', metaKey: true })
    expect(store.getState().playing).toBe(false)
  })
})
