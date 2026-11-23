/** The part of `VideoEncoder` we need to ask "can you do this?". Swapped for a fake in tests. */
export interface VideoEncoderStatic {
  isConfigSupported(config: {
    codec: string
    width: number
    height: number
    bitrate: number
    framerate: number
  }): Promise<{ supported?: boolean }>
}

export const MP4_MISSING_MESSAGE = 'MP4 needs Chrome, Edge or Safari. You can export a GIF instead.'
export const H264_SIZE_MESSAGE = 'This browser cannot make an MP4 at this size. You can export a GIF instead.'

/** H.264 High profile (levels 5.2, 4.2, 4.0), then Main 4.0, then Baseline 3.1. Tried in this order. */
export const H264_CODECS: readonly string[] = ['avc1.640034', 'avc1.64002A', 'avc1.640028', 'avc1.4D0028', 'avc1.42E01F']

export type ExportSupport =
  | { kind: 'mp4'; codec: string; bitrate: number }
  | { kind: 'gif-only'; message: string }

/** About 0.1 bit per pixel per frame: sharp enough for motion graphics. */
export function suggestedBitrate(width: number, height: number, fps: number): number {
  return Math.round(width * height * fps * 0.1)
}

function browserEncoder(): VideoEncoderStatic | undefined {
  return (globalThis as { VideoEncoder?: VideoEncoderStatic }).VideoEncoder
}

/** Checks if this browser can make an H.264 MP4 at the given size. Otherwise says why GIF is offered. */
export async function detectExport(
  width: number,
  height: number,
  fps: number,
  encoder: VideoEncoderStatic | undefined = browserEncoder(),
): Promise<ExportSupport> {
  if (!encoder || typeof encoder.isConfigSupported !== 'function') {
    return { kind: 'gif-only', message: MP4_MISSING_MESSAGE }
  }
  const bitrate = suggestedBitrate(width, height, fps)
  for (const codec of H264_CODECS) {
    try {
      const result = await encoder.isConfigSupported({ codec, width, height, bitrate, framerate: fps })
      if (result.supported) return { kind: 'mp4', codec, bitrate }
    } catch {
      // This codec string is not accepted here. Try the next one.
    }
  }
  return { kind: 'gif-only', message: H264_SIZE_MESSAGE }
}
