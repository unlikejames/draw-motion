import { describe, expect, it } from 'vitest'
import { buildTemplate } from '../templates/templates'
import { createEditorStore } from './editorStore'
import { snapshotProject } from './projectStorage'
import { ownPictureIds, projectFileName, readProjectFile, writeProjectFile } from './projectFile'

function projectWithPhoto() {
  const store = createEditorStore(buildTemplate('drop', 'reel'), { sceneName: "Mary's sneaker reel" })
  const st = store.getState()
  const scene = st.document
  const shoe = scene.objects.find((o) => o.kind === 'image' && o.imageId === 'tpl2-sneaker')
  if (!shoe || shoe.kind !== 'image') throw new Error('no sneaker')
  st.edit((s) => ({ ...s, objects: s.objects.map((o) => (o.id === shoe.id ? { ...o, imageId: 'picture-1' } : o)) }))
  return snapshotProject(store.getState())
}

describe('project file (Save project / Open project, James 2 Dec)', () => {
  it('carries every scene and the user\'s own pictures, not the template ones, and reads back the same', async () => {
    const project = projectWithPhoto()
    expect(ownPictureIds(project)).toEqual(['picture-1'])
    const photo = new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'image/png' })
    const file = await writeProjectFile(project, (id) => (id === 'picture-1' ? photo : null))
    const read = await readProjectFile(file)
    expect(read?.project).toEqual(project)
    const back = read?.pictures.get('picture-1')
    expect(back?.type).toBe('image/png')
    expect([...new Uint8Array(await (back as Blob).arrayBuffer())]).toEqual([1, 2, 3, 250])
    expect([...(read?.pictures.keys() ?? [])]).toEqual(['picture-1'])
  })

  it('anything else is not a project', async () => {
    expect(await readProjectFile(new Blob(['not json']))).toBeNull()
    expect(await readProjectFile(new Blob([JSON.stringify({ kind: 'other' })]))).toBeNull()
    expect(await readProjectFile(new Blob([JSON.stringify({ kind: 'draw-motion-project', project: { nope: 1 } })]))).toBeNull()
  })

  it('names the file after the project, safe for any computer', () => {
    expect(projectFileName("Mary's sneaker reel")).toBe("Mary's sneaker reel.drawmotion")
    expect(projectFileName('a/b:c?')).toBe('abc.drawmotion')
    expect(projectFileName('   ')).toBe('Draw Motion project.drawmotion')
  })
})
