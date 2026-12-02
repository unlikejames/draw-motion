// @vitest-environment jsdom
import { buildTemplate } from '../templates/templates'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makePath } from '../engine/testHelpers'
import { createFakeCtx } from '../render/testCtx'
import type { Scene } from '../render/scene'
import { App } from '../app/EditorApp'
import { startAutosave } from './autosave'
import { createEditorStore } from './editorStore'
import { CANT_SAVE, MemoryStorage, readProject, snapshotProject, stamped, toRestored } from './projectStorage'
import type { SavedProject } from './projectStorage'
import { setSpeed } from './documentEdits'
import { withBackground } from './testScene'

const scene: Scene = { width: 1080, height: 1920, background: '#fff', paths: [makePath({ id: 'a' })], objects: [] }

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1440 })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('saving the project (R11)', () => {
  it('saves at most a second after a change, once for a burst; selection and zoom are not changes', async () => {
    vi.useFakeTimers()
    const store = createEditorStore(scene)
    const storage = new MemoryStorage()
    const autosave = startAutosave(store, storage, { target: null })
    store.getState().selectPath(null)
    store.getState().setView({ scale: 2, x: 0, y: 0 })
    await vi.advanceTimersByTimeAsync(2000)
    expect(storage.saves).toBe(0)
    store.getState().edit(setSpeed('a', 10))
    store.getState().edit(setSpeed('a', 20))
    store.getState().setMoreOptionsOpen(true)
    await vi.advanceTimersByTimeAsync(999)
    expect(storage.saves).toBe(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(storage.saves).toBe(1)
    expect(storage.project?.scenes[0]?.scene.paths[0]?.motion.speed).toBe(20)
    expect(storage.project?.moreOptionsOpen).toBe(true)
    autosave.stop()
  })

  it('saves at once when the page is hidden', async () => {
    const store = createEditorStore(scene)
    const storage = new MemoryStorage()
    const target = new EventTarget()
    const autosave = startAutosave(store, storage, { target: target as unknown as Window, delayMs: 60_000 })
    store.getState().edit(withBackground('#111111'))
    target.dispatchEvent(new Event('pagehide'))
    await waitFor(() => expect(storage.saves).toBe(1))
    autosave.stop()
  })

  it('keeps every scene, the scene on the canvas, hidden paths and recent colours; not the history, selection or zoom', () => {
    const store = createEditorStore(scene)
    store.getState().edit(withBackground('#111111'))
    store.getState().addScene({ ...scene, width: 1920, height: 1080 }, 'Wide')
    store.getState().toggleHidden('a')
    store.getState().addRecentColour('#0EA5E9')
    const saved = snapshotProject(store.getState())
    expect(saved.scenes.map((s) => [s.name, s.scene.width, s.hiddenPathIds])).toEqual([
      ['Scene 1', 1080, []],
      ['Wide', 1920, ['a']],
    ])
    expect(saved.scenes[0]?.scene.background).toBe('#111111')
    expect(saved.currentSceneId).toBe(store.getState().currentSceneId)
    expect(saved.recentColours).toEqual(['#0EA5E9'])
    expect(JSON.stringify(saved)).not.toMatch(/undo|redo|selected|view/)
  })

  it('[PBT] a saved project opens again exactly as it was (scenes, canvas scene, settings)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4 }), fc.integer({ min: 0, max: 3 }), fc.boolean(), (count, pick, more) => {
        const store = createEditorStore(scene)
        for (let i = 1; i < count; i++) store.getState().addScene({ ...scene, width: 100 * (i + 1) }, `S${i}`)
        const target = store.getState().scenes[Math.min(pick, count - 1)]?.id ?? 'scene-1'
        store.getState().switchScene(target)
        store.getState().setMoreOptionsOpen(more)
        const saved = readProject(JSON.parse(JSON.stringify(snapshotProject(store.getState())))) as SavedProject
        const again = createEditorStore(scene)
        again.getState().restoreProject(toRestored(saved))
        const a = again.getState()
        expect(a.scenes.map((s) => s.name)).toEqual(store.getState().scenes.map((s) => s.name))
        expect(a.currentSceneId).toBe(target)
        expect(a.document).toEqual(store.getState().document)
        expect(a.moreOptionsOpen).toBe(more)
        expect(a.undoStack).toEqual([])
      }),
    )
  })

  it('a broken or foreign save is ignored', () => {
    for (const bad of [null, 1, 'x', {}, { version: 2, scenes: [] }, { version: 1, scenes: [] }, { version: 1, scenes: [{ id: 'a' }] }]) expect(readProject(bad)).toBeNull()
  })

  it('a storage error shows the toast once and the work goes on', async () => {
    vi.useFakeTimers()
    const store = createEditorStore(scene)
    const storage = new MemoryStorage()
    storage.saveProject = () => Promise.reject(new Error('full'))
    const autosave = startAutosave(store, storage, { target: null })
    store.getState().edit(withBackground('#111111'))
    await vi.advanceTimersByTimeAsync(1000)
    expect(store.getState().toast?.text).toBe(CANT_SAVE)
    store.getState().dismissToast(store.getState().toast?.id ?? 0)
    store.getState().edit(withBackground('#222222'))
    await vi.advanceTimersByTimeAsync(1000)
    expect(store.getState().toast).toBeNull()
    expect(store.getState().document.background).toBe('#222222')
    autosave.stop()
  })
})

describe('the app with a saved project (R11.2, R11.4)', () => {
  it('opens on the start screen; with a saved project its card shows under Your projects, and it reopens on the saved scene', async () => {
    const storage = new MemoryStorage()
    render(<App storage={storage} />)
    expect(await screen.findByRole('heading', { name: 'What are you making today?' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Your projects' })).toBeNull()
    cleanup()
    const store = createEditorStore(scene)
    store.getState().addScene({ ...scene, width: 1920, height: 1080 }, 'Ending')
    await storage.saveProject(stamped(snapshotProject(store.getState()), Date.now() - 5 * 60_000))
    render(<App storage={storage} />)
    expect(await screen.findByRole('heading', { name: 'Your projects' })).toBeTruthy()
    // a plain "Scene 1" project is Untitled
    expect(screen.getByText('Untitled')).toBeTruthy()
    expect(screen.getByText('Edited 5 min ago')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Untitled, edited 5 min ago' }))
    expect(await screen.findByText('Ending', { selector: '.dm-stage__label--on .dm-stage__name' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Undo' }).hasAttribute('disabled')).toBe(true)
  })

  it('autosave stamps the time it saves', async () => {
    vi.useFakeTimers()
    const storage = new MemoryStorage()
    const store = createEditorStore(scene)
    const autosave = startAutosave(store, storage, { delayMs: 10, target: null, now: () => 1234 })
    store.getState().edit(withBackground('#123456'))
    await vi.advanceTimersByTimeAsync(10)
    expect(storage.project?.savedAt).toBe(1234)
    expect((await storage.loadProject())?.savedAt).toBe(1234)
    autosave.stop()
    vi.useRealTimers()
  })

  it('a new project from the start screen replaces the saved one, pictures too', async () => {
    const storage = new MemoryStorage()
    await storage.saveImage('picture-1', new Blob(['x'], { type: 'image/png' }))
    render(<App storage={storage} />)
    fireEvent.click(await screen.findByRole('button', { name: /^Juicy burgers$/ }))
    await waitFor(() => expect(storage.project?.scenes[0]?.scene.background).toEqual(buildTemplate('winding-rise', 'reel').background))
    expect(storage.images.size).toBe(0)
  })

  it('a saved picture is put back under its own id, and new ids come after it', async () => {
    const { loadSaved } = await import('../app/EditorApp')
    const storage = new MemoryStorage()
    const store = createEditorStore({ ...scene, objects: [{ id: 'o', pathId: 'a', kind: 'image', imageId: 'picture-3', width: 10, height: 10 }] })
    await storage.saveProject(snapshotProject(store.getState()))
    await storage.saveImage('picture-3', new Blob(['x'], { type: 'image/png' }))
    const saved = await loadSaved(storage)
    expect(saved?.library.nextId()).toBe('picture-4')
  })
})
