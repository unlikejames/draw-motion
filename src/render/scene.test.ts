import { describe, expect, it } from 'vitest'
import { FORMAT_SIZES, objectsOnPath } from './scene'
import type { Scene } from './scene'
import { ImageStore, loadImageEntry } from './imageStore'
import { makePath } from '../engine/testHelpers'

describe('FORMAT_SIZES', () => {
  it('uses the real pixel sizes', () => {
    expect(FORMAT_SIZES.reel).toEqual({ width: 1080, height: 1920 })
    expect(FORMAT_SIZES.post).toEqual({ width: 1080, height: 1080 })
    expect(FORMAT_SIZES.wide).toEqual({ width: 1920, height: 1080 })
  })
})

describe('objectsOnPath', () => {
  it('keeps train order and only returns objects of that path', () => {
    const scene: Scene = {
      width: 100,
      height: 100,
      background: '#fff',
      paths: [makePath({ id: 'a' }), makePath({ id: 'b' })],
      objects: [
        { id: '1', pathId: 'a', kind: 'shape', shape: 'circle', size: 10, fill: '#000' },
        { id: '2', pathId: 'b', kind: 'text', text: 'x', fontSize: 10, fontWeight: 400, fill: '#000' },
        { id: '3', pathId: 'a', kind: 'image', imageId: 'i', width: 10, height: 10 },
      ],
    }
    expect(objectsOnPath(scene, 'a').map((o) => o.id)).toEqual(['1', '3'])
    expect(objectsOnPath(scene, 'none')).toEqual([])
  })
})

describe('ImageStore', () => {
  const entry = { source: {} as CanvasImageSource, width: 4, height: 3 }

  it('returns what was stored and undefined for a missing id', () => {
    const store = new ImageStore()
    expect(store.get('a')).toBeUndefined()
    store.set('a', entry)
    expect(store.get('a')).toBe(entry)
    expect(store.has('a')).toBe(true)
    store.delete('a')
    expect(store.has('a')).toBe(false)
  })

  it('loadImageEntry reads the size from the decoded image', async () => {
    const fake = { width: 640, height: 480 } as unknown as CanvasImageSource & { width: number; height: number }
    const loaded = await loadImageEntry(new Blob(['x']), async () => fake)
    expect(loaded).toEqual({ source: fake, width: 640, height: 480 })
  })
})
