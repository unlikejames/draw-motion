import type { Feel, Path, PausePoint, Point } from '../../engine'
import type { ImageEntry } from '../../render/imageStore'
import { FORMAT_SIZES } from '../../render/scene'
import type { Scene } from '../../render/scene'

// TEMPORARY: the hard-coded scene for the dev test page. Delete with src/app/dev when the real editor lands.

export const DEV_PATH_ID = 'dev-path'
export const SAMPLE_IMAGE_ID = 'sample'

/** The motion controls on the dev page. */
export interface DevSettings {
  feel: Feel
  /** 0-100 */
  speed: number
  /** 0-100 */
  spacing: number
  loop: boolean
  reverse: boolean
  faceDirection: boolean
  /** 0-1 */
  smoothness: number
  /** Off: the star passes the pause point without stopping (the others still stop). */
  starStops: boolean
}

export const DEV_DEFAULTS: DevSettings = {
  feel: 'glide',
  speed: 40,
  spacing: 12,
  loop: true,
  reverse: false,
  faceDirection: false,
  smoothness: 0.3,
  starStops: true,
}

/** One stop in the middle of the path, for 1.5 s. */
export const DEV_PAUSE: PausePoint = { at: 0.5, seconds: 1.5 }

/** Object ids on the dev page. */
export const STAR_ID = 'star'

/** A smooth S down the Reel canvas, as flattened points. */
export function sPathPoints(): Point[] {
  const count = 60
  const points: Point[] = []
  for (let k = 0; k <= count; k++) {
    const u = k / count
    points.push({ x: Math.round((540 + 330 * Math.sin(u * 2 * Math.PI)) * 100) / 100, y: 320 + 1280 * u })
  }
  return points
}

/** The Reel 9:16 scene (1080 x 1920): one path, three objects (picture, shape, text), one pause point. */
export function makeDevScene(settings: DevSettings = DEV_DEFAULTS): Scene {
  const path: Path = {
    id: DEV_PATH_ID,
    points: sPathPoints(),
    pauses: [settings.starStops ? { ...DEV_PAUSE } : { ...DEV_PAUSE, overrides: { [STAR_ID]: { stops: false } } }],
    feel: settings.feel,
    motion: {
      speed: settings.speed,
      spacing: settings.spacing,
      loop: settings.loop,
      reverse: settings.reverse,
      faceDirection: settings.faceDirection,
      smoothness: settings.smoothness,
    },
  }
  return {
    ...FORMAT_SIZES.reel,
    background: '#EFE9E1',
    paths: [path],
    objects: [
      { id: 'photo', pathId: DEV_PATH_ID, kind: 'image', imageId: SAMPLE_IMAGE_ID, width: 220, height: 220 },
      { id: STAR_ID, pathId: DEV_PATH_ID, kind: 'shape', shape: 'star', size: 160, fill: '#F97316' },
      { id: 'label', pathId: DEV_PATH_ID, kind: 'text', text: 'SALE', fontSize: 110, fontWeight: 800, fill: '#1C1917' },
    ],
  }
}

const SAMPLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">' +
  '<rect width="400" height="400" rx="56" fill="#FFFFFF"/>' +
  '<path d="M60 270 L60 205 Q60 185 82 185 L165 185 Q185 140 232 165 L335 225 Q356 237 356 262 L356 270 Z" fill="#6366F1"/>' +
  '<rect x="50" y="268" width="316" height="34" rx="17" fill="#1C1917"/>' +
  '<circle cx="120" cy="228" r="8" fill="#FFFFFF"/><circle cx="160" cy="214" r="8" fill="#FFFFFF"/>' +
  '<path d="M210 205 L300 248" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/></svg>'

/** A small built-in picture so the dev page needs no upload. */
export const SAMPLE_IMAGE_URL = `data:image/svg+xml;utf8,${encodeURIComponent(SAMPLE_SVG)}`

type ImageMaker = (src: string) => Promise<{ width: number; height: number } & CanvasImageSource>

function decodeInBrowser(src: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.src = src
  return img.decode().then(() => img)
}

/** Decodes the sample picture in the browser. `make` is only swapped out in tests. */
export async function loadSampleImage(make: ImageMaker = decodeInBrowser): Promise<ImageEntry> {
  const image = await make(SAMPLE_IMAGE_URL)
  return { source: image, width: 400, height: 400 }
}
