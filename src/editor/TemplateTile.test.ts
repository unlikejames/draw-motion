import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { FORMAT_SIZES } from '../render/scene'
import { SCREEN, blankOutline, mockupFor } from './TemplateTile'

describe('template tile shapes (Figma v8 310:613)', () => {
  it('each preset gets its own flat screen and Blank outline', () => {
    expect(mockupFor(FORMAT_SIZES.reel)).toBe('reel')
    expect(mockupFor(FORMAT_SIZES.post)).toBe('post')
    expect(mockupFor(FORMAT_SIZES.wide)).toBe('wide')
    expect(blankOutline(FORMAT_SIZES.reel, 'reel')).toEqual({ width: 90, height: 160 })
    expect(blankOutline(FORMAT_SIZES.post, 'post')).toEqual({ width: 124, height: 155 })
    expect(blankOutline(FORMAT_SIZES.wide, 'wide')).toEqual({ width: 160, height: 90 })
    // Post's screen is 4:5
    expect(SCREEN.post.width / SCREEN.post.height).toBeCloseTo(4 / 5, 5)
  })

  it('[PBT] a custom size uses the nearest mockup, and its Blank outline keeps its shape inside 160 x 160', () => {
    fc.assert(
      fc.property(fc.integer({ min: 16, max: 4096 }), fc.integer({ min: 16, max: 4096 }), (width, height) => {
        const kind = mockupFor({ width, height })
        expect(['reel', 'post', 'wide']).toContain(kind)
        const o = blankOutline({ width, height }, kind)
        expect(o.width).toBeLessThanOrEqual(160)
        expect(o.height).toBeLessThanOrEqual(160)
        expect(Math.max(o.width, o.height)).toBeGreaterThanOrEqual(155)
      }),
    )
  })
})
