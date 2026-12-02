import { describe, expect, it } from 'vitest'
import { createEditorStore } from './editorStore'
import { LEGACY_ID, MemoryShelf, snapshotProject, stamped } from './projectStorage'
import { makeTestScene } from './testScene'

const project = (name: string, at: number) => stamped(snapshotProject(createEditorStore(makeTestScene(), { sceneName: name }).getState()), at)

describe('the shelf: every project kept in this browser (James, 2 Dec)', () => {
  it('a new project never erases another; the list is newest first', async () => {
    const shelf = new MemoryShelf()
    const a = shelf.newId()
    const b = shelf.newId()
    expect(a).not.toBe(b)
    await shelf.storage(a).saveProject(project('Bag sale', 1000))
    await shelf.storage(b).clear() // a new project clears only its own place
    await shelf.storage(b).saveProject(project('Phone launch', 2000))
    const list = await shelf.list()
    expect(list.map((x) => x.project.scenes[0]?.name)).toEqual(['Phone launch', 'Bag sale'])
  })

  it('each project keeps its own pictures, even with the same picture ids', async () => {
    const shelf = new MemoryShelf()
    const one = shelf.storage('one')
    const two = shelf.storage('two')
    await one.saveImage('picture-1', new Blob(['a']))
    await two.saveImage('picture-1', new Blob(['bb']))
    expect((await one.loadImage('picture-1'))?.size).toBe(1)
    expect((await two.loadImage('picture-1'))?.size).toBe(2)
    await shelf.remove('one')
    expect(await one.loadImage('picture-1')).toBeNull()
    expect((await two.loadImage('picture-1'))?.size).toBe(2)
  })

  it('the project saved before projects had ids stays one of them, with its pictures where they were', async () => {
    const shelf = new MemoryShelf()
    shelf.projects.set(LEGACY_ID, project('Old work', 500))
    shelf.images.set('picture-1', new Blob(['x']))
    expect((await shelf.list()).map((x) => x.id)).toEqual([LEGACY_ID])
    expect(await shelf.storage(LEGACY_ID).loadImage('picture-1')).not.toBeNull()
  })
})
