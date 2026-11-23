import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { detectExport, H264_CODECS, H264_SIZE_MESSAGE, MP4_MISSING_MESSAGE, suggestedBitrate } from './support'
import type { VideoEncoderStatic } from './support'

function fake(supported: (codec: string) => boolean | Error): VideoEncoderStatic & { asked: string[] } {
  const asked: string[] = []
  return {
    asked,
    async isConfigSupported(config) {
      asked.push(config.codec)
      const answer = supported(config.codec)
      if (answer instanceof Error) throw answer
      return { supported: answer }
    },
  }
}

describe('detectExport', () => {
  it('offers GIF and names the browsers when VideoEncoder is missing', async () => {
    const result = await detectExport(1080, 1920, 30, undefined)
    expect(result).toEqual({ kind: 'gif-only', message: MP4_MISSING_MESSAGE })
    expect(MP4_MISSING_MESSAGE).toContain('Chrome, Edge or Safari')
  })

  it('treats an object without isConfigSupported as missing', async () => {
    const result = await detectExport(1080, 1920, 30, {} as VideoEncoderStatic)
    expect(result.kind).toBe('gif-only')
  })

  it('picks the first codec the browser accepts', async () => {
    const enc = fake((c) => c === H264_CODECS[0])
    const result = await detectExport(1920, 1080, 60, enc)
    expect(result).toEqual({ kind: 'mp4', codec: H264_CODECS[0], bitrate: suggestedBitrate(1920, 1080, 60) })
    expect(enc.asked).toEqual([H264_CODECS[0]])
  })

  it('falls back to the next codec', async () => {
    const enc = fake((c) => c === H264_CODECS[2])
    const result = await detectExport(1080, 1920, 30, enc)
    expect(result).toMatchObject({ kind: 'mp4', codec: H264_CODECS[2] })
    expect(enc.asked).toEqual(H264_CODECS.slice(0, 3))
  })

  it('falls back to GIF with a clear message when H.264 is not supported at this size', async () => {
    const result = await detectExport(1080, 1920, 30, fake(() => false))
    expect(result).toEqual({ kind: 'gif-only', message: H264_SIZE_MESSAGE })
  })

  it('survives a codec check that throws', async () => {
    const enc = fake((c) => (c === H264_CODECS[0] ? new Error('bad codec string') : c === H264_CODECS[1]))
    expect(await detectExport(1080, 1920, 30, enc)).toMatchObject({ kind: 'mp4', codec: H264_CODECS[1] })
    expect((await detectExport(1080, 1920, 30, fake(() => new Error('nope')))).kind).toBe('gif-only')
  })

  it('asks with the real size, frame rate and bitrate', async () => {
    const seen: unknown[] = []
    await detectExport(1080, 1920, 60, {
      async isConfigSupported(config) {
        seen.push(config)
        return { supported: true }
      },
    })
    expect(seen[0]).toEqual({ codec: H264_CODECS[0], width: 1080, height: 1920, bitrate: 12441600, framerate: 60 })
  })
})

describe('suggestedBitrate', () => {
  it('[PBT] grows with size and frame rate and is a whole number', () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 4000 }), fc.integer({ min: 2, max: 4000 }), (w, h) => {
        const a = suggestedBitrate(w, h, 30)
        return Number.isInteger(a) && suggestedBitrate(w, h, 60) >= a && suggestedBitrate(w + 2, h, 30) >= a
      }),
    )
  })
})
