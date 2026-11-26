import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import type { Scene } from '../../render/scene'
import type { SavedProject } from '../../store/projectStorage'
import { readProject } from '../../store/projectStorage'
import { continueInfo, editedAgo } from './continueInfo'

const scene = (width: number, height: number): Scene => ({ width, height, background: '#fff', paths: [], objects: [] })
const project = (sizes: [number, number][], savedAt?: number): SavedProject => ({
  version: 1,
  scenes: sizes.map(([w, h], i) => ({ id: `s${i}`, name: `Scene ${i + 1}`, scene: scene(w, h), hiddenPathIds: [] })),
  currentSceneId: 's0',
  moreOptionsOpen: false,
  recentColours: [],
  ...(savedAt === undefined ? {} : { savedAt }),
})

describe('"Pick up where you left off" wording (Figma 310:781)', () => {
  it('says how long ago it was edited', () => {
    const now = 10 * 86_400_000
    expect(editedAgo(now - 20_000, now)).toBe('edited just now')
    expect(editedAgo(now - 5 * 60_000, now)).toBe('edited 5 min ago')
    expect(editedAgo(now - 60 * 60_000, now)).toBe('edited 1 hour ago')
    expect(editedAgo(now - 3 * 60 * 60_000, now)).toBe('edited 3 hours ago')
    expect(editedAgo(now - 30 * 60 * 60_000, now)).toBe('edited yesterday')
    expect(editedAgo(now - 4 * 86_400_000, now)).toBe('edited 4 days ago')
    expect(editedAgo(now + 5000, now)).toBe('edited just now') // a clock that moved back
  })

  it('names the scene on the canvas, its size, the scene count and the time', () => {
    const now = 1_000_000_000
    expect(continueInfo(project([[1080, 1920], [1080, 1920]], now - 5 * 60_000), now)).toEqual({ name: 'Scene 1', line: 'Reel 9:16 · 2 scenes · edited 5 min ago' })
    expect(continueInfo(project([[1080, 1350]]), now)).toEqual({ name: 'Scene 1', line: 'Post 4:5 · 1 scene' })
    expect(continueInfo({ ...project([[1920, 1080], [1200, 800]]), currentSceneId: 's1' }, now).line).toBe('1200 × 800 · 2 scenes')
  })

  it('[PBT] the time saved survives a read back; anything else is dropped', () => {
    fc.assert(
      fc.property(fc.oneof(fc.integer({ min: 0, max: 4_000_000_000_000 }), fc.constant(undefined)), (t) => {
        const back = readProject(JSON.parse(JSON.stringify(project([[1080, 1920]], t))))
        expect(back?.savedAt).toBe(t)
      }),
    )
    expect(readProject({ ...project([[1080, 1920]]), savedAt: 'yesterday' })?.savedAt).toBeUndefined()
  })
})
