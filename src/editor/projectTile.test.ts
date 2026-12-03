import { describe, expect, it } from 'vitest'
import { BARE_BOX, bareSize } from './TemplateTile'
import { editorPictureCount } from './preloadPictures'

describe('project cards show the work alone (James, 3 Dec)', () => {
  it('fits the scene into the tile at its own shape', () => {
    expect(bareSize({ width: 1080, height: 1920 })).toEqual({ width: 88, height: BARE_BOX })
    expect(bareSize({ width: 1920, height: 1080 })).toEqual({ width: BARE_BOX, height: 88 })
    expect(bareSize({ width: 1080, height: 1350 })).toEqual({ width: 125, height: BARE_BOX })
  })
})

describe('the editor pictures load while the start screen is open', () => {
  it('queues every picture in the editor assets', () => {
    expect(editorPictureCount()).toBeGreaterThan(50)
  })
})
