import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { clock, fileSizeText, formatOf, lengthText, previewSize } from './doneInfo'

describe('the done window\'s words (Figma 363:9392)', () => {
  it('the format of a size (a smaller GIF keeps its shape)', () => {
    expect(formatOf(540, 960)).toBe('reel')
    expect(formatOf(1200, 800)).toBeNull()
  })

  it('file size, length and clock', () => {
    expect(fileSizeText(2_100_000)).toBe('2.1 MB')
    expect(fileSizeText(840_000)).toBe('840 KB')
    expect(fileSizeText(1)).toBe('1 KB')
    expect(lengthText({ durationMs: 3000, loops: 2 }, true)).toBe('3.0 s · loops')
    expect(lengthText({ durationMs: 2500, loops: 1 }, false)).toBe('2.5 s · plays once')
    expect(clock(1.4)).toBe('0:01')
    expect(clock(65)).toBe('1:05')
    expect(clock(Number.NaN)).toBe('0:00')
  })

  it('the video box: 252 x 448 for 9:16 as in Figma; a wide video is 336 wide', () => {
    expect(previewSize(1080, 1920)).toEqual({ width: 252, height: 448 })
    expect(previewSize(1920, 1080)).toEqual({ width: 336, height: 189 })
  })

  it('[PBT] the video box keeps the real shape and never goes past 336 x 448', () => {
    fc.assert(
      fc.property(fc.integer({ min: 200, max: 3840 }), fc.integer({ min: 200, max: 3840 }), (w, h) => {
        const b = previewSize(w, h)
        expect(b.width).toBeLessThanOrEqual(336)
        expect(b.height).toBeLessThanOrEqual(448)
        expect(Math.abs(b.width / b.height - w / h)).toBeLessThan(0.05 * (w / h) + 0.02)
      }),
    )
  })
})
