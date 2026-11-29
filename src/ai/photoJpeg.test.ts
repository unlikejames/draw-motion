import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { PHOTO_SIDE, fitSide } from './photoJpeg'

describe('the photo for the AI', () => {
  it('shrinks to 512 px on the longer side and keeps the proportions', () => {
    expect(fitSide(4000, 3000)).toEqual({ width: 512, height: 384 })
    expect(fitSide(1000, 2000)).toEqual({ width: 256, height: 512 })
    expect(fitSide(300, 200)).toEqual({ width: 300, height: 200 }) // never bigger than the picture
  })
  it('[PBT] the longer side is never over 512 and a side is never 0', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 12000 }), fc.integer({ min: 1, max: 12000 }), (w, h) => {
        const r = fitSide(w, h)
        return Math.max(r.width, r.height) <= PHOTO_SIDE && r.width >= 1 && r.height >= 1
      }),
    )
  })
})
