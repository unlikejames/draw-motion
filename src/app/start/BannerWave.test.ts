import { describe, expect, it } from 'vitest'
import { defaultStyle, duration } from 'distortion-waves'
import { BANNER_WAVE_EVERY_MS, BANNER_WAVE_NEXT_AT, BANNER_WAVE_STYLE } from './BannerWave'

describe('banner glow timing (James, 3 Dec: no long wait, no abrupt cut)', () => {
  it('a new pass starts once the last one has played two thirds of its length (when its glow has faded)', () => {
    const full = duration({ ...defaultStyle('horizontal'), ...BANNER_WAVE_STYLE }) * 1000
    expect(BANNER_WAVE_EVERY_MS).toBeCloseTo(full * BANNER_WAVE_NEXT_AT, -2)
    expect(BANNER_WAVE_EVERY_MS).toBeLessThan(2500)
  })
})
