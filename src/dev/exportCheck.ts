import { buildFromPlan } from '../ai/buildFromPlan'
import { PoseCache } from '../engine'
import { GIF_CHECK_FPS, checkPlan, checkTimes, difference, handChanged, handTimes } from './exportCheckPlan'
import { loadTemplateImages } from '../editor/templateImages'
import { exportGif, planGif } from '../export/gif'
import { exportMp4 } from '../export/mp4'
import { frameTimeMs, planExport } from '../export/plan'
import { detectExport } from '../export/support'
import { ImageStore } from '../render/imageStore'
import { renderScene } from '../render/renderScene'
import { FORMAT_SIZES } from '../render/scene'
import type { Scene } from '../render/scene'
import { TEMPLATE_IMAGES } from '../templates/images'

const MP4_FPS = 30
const GIF_FPS = GIF_CHECK_FPS

const log = (s: string) => {
  const el = document.getElementById('log')
  if (el) el.textContent = `${el.textContent ?? ''}\n${s}`
}

function canvasOf(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('no 2d canvas')
  return { canvas, ctx }
}

/**
 * The preview as the stage player draws it: one PoseCache, the clock moved by uneven frame steps (like requestAnimationFrame
 * on a busy page, 10-24 ms), drawn at every step, and caught exactly at each asked time.
 */
function previewFrames(scene: Scene, images: ImageStore, scale: number, times: number[]): ImageData[] {
  const w = Math.round(scene.width * scale)
  const h = Math.round(scene.height * scale)
  const { ctx } = canvasOf(w, h)
  const cache = new PoseCache()
  const out: ImageData[] = []
  let now = 0
  let seed = 7
  const step = () => {
    seed = (seed * 16807) % 2147483647
    return 10 + (seed % 1500) / 100
  }
  const draw = (t: number) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, w, h)
    renderScene(ctx, scene, t, { scale, showPaths: false, images, cache })
  }
  for (const target of [...times].sort((a, b) => a - b)) {
    while (now + step() < target) {
      now += step()
      draw(now)
    }
    now = target
    draw(now)
    out.push(ctx.getImageData(0, 0, w, h))
  }
  return out
}

async function mp4Frames(blob: Blob, width: number, height: number, frames: number[], fps: number): Promise<ImageData[]> {
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.src = URL.createObjectURL(blob)
  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = () => resolve()
    video.onerror = () => reject(new Error('the MP4 does not play here'))
  })
  const { ctx } = canvasOf(width, height)
  const out: ImageData[] = []
  for (const n of frames) {
    // the middle of frame n's time, so the right frame shows
    video.currentTime = (n + 0.5) / fps
    await new Promise<void>((resolve) => (video.onseeked = () => resolve()))
    ctx.drawImage(video, 0, 0, width, height)
    out.push(ctx.getImageData(0, 0, width, height))
  }
  URL.revokeObjectURL(video.src)
  return out
}

async function gifFrames(blob: Blob, width: number, height: number, frames: number[]): Promise<ImageData[]> {
  const decoder = new ImageDecoder({ data: await blob.arrayBuffer(), type: 'image/gif' })
  await decoder.tracks.ready
  const { ctx } = canvasOf(width, height)
  const out: ImageData[] = []
  for (const n of frames) {
    const { image } = await decoder.decode({ frameIndex: n })
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(image, 0, 0, width, height)
    image.close()
    out.push(ctx.getImageData(0, 0, width, height))
  }
  decoder.close()
  return out
}

function toCanvas(img: ImageData): HTMLCanvasElement {
  const { canvas, ctx } = canvasOf(img.width, img.height)
  ctx.putImageData(img, 0, 0)
  return canvas
}

/** One picture per moment: preview | MP4 frame | GIF frame, 270 x 480 each, with a label bar. */
async function savePair(name: string, title: string, parts: { label: string; img: ImageData }[]): Promise<void> {
  const W = 270
  const H = 480
  const bar = 44
  const { canvas, ctx } = canvasOf(parts.length * W + (parts.length - 1) * 8, H + bar)
  ctx.fillStyle = '#222'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#fbbf24'
  ctx.font = '600 13px Inter, system-ui, sans-serif'
  ctx.fillText(`${new URLSearchParams(location.search).get('scene') === 'hand' ? 'STAND-IN DESIGNER, CHANGED BY HAND' : 'STAND-IN DESIGNER'} · ${title}`, 4, 16)
  parts.forEach((p, i) => {
    ctx.fillStyle = '#ddd'
    ctx.font = '500 12px Inter, system-ui, sans-serif'
    ctx.fillText(p.label, i * (W + 8) + 4, 36)
    ctx.drawImage(toCanvas(p.img), i * (W + 8), bar, W, H)
  })
  document.getElementById('root')?.appendChild(canvas)
  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (png) await fetch(`/__dev/export-check/${name}.png`, { method: 'POST', body: png })
}

async function main(): Promise<void> {
  const size = FORMAT_SIZES.reel
  const images = new ImageStore()
  await loadTemplateImages(images)
  const pic = TEMPLATE_IMAGES.sneaker
  const plan = checkPlan(size)
  const built = buildFromPlan(plan, { size, photo: { imageId: pic.id, width: pic.width, height: pic.height, fileName: 'sneaker.png' } })
  const hand = new URLSearchParams(location.search).get('scene') === 'hand'
  const scene = hand ? handChanged(built) : built
  const prefix = hand ? 'hand-' : ''
  const looks = scene.objects.map((o) => `${o.kind}${o.kind === 'text' ? ` "${o.text}"` : ''}: ${JSON.stringify(o.look ?? {})}`)
  log(`plan ${plan.duration} s, ${plan.objects.length} objects\n${looks.join('\n')}`)

  const moments = hand ? handTimes() : checkTimes(plan)
  const gifN = moments.map((m) => m.gifFrame)
  const mp4N = gifN.map((k) => k * (MP4_FPS / GIF_FPS))
  const mp4Ms = mp4N.map((n) => frameTimeMs(MP4_FPS, n))
  const gifMs = gifN.map((k) => frameTimeMs(GIF_FPS, k))
  log(`moments: ${moments.map((m, i) => `${m.label} @ ${Math.round(mp4Ms[i] ?? 0)} ms`).join(' · ')}`)

  const mp4Plan = planExport(scene, { fps: MP4_FPS, loops: 1 })
  const support = await detectExport(mp4Plan.width, mp4Plan.height, MP4_FPS)
  if (support.kind !== 'mp4') throw new Error(support.message)
  const mp4 = await exportMp4(scene, { fps: MP4_FPS, loops: 1, images, codec: support.codec, bitrate: support.bitrate })
  if (mp4.status !== 'done') throw new Error(`MP4: ${mp4.status === 'error' ? mp4.message : 'cancelled'}`)
  log(`MP4 ${mp4Plan.width} x ${mp4Plan.height}, ${mp4Plan.frameCount} frames, ${Math.round(mp4.blob.size / 1024)} KB (${support.codec})`)

  const gifPlan = planGif(scene, { fps: MP4_FPS, loops: 1 })
  const gif = await exportGif(scene, { fps: MP4_FPS, loops: 1, images })
  if (gif.status !== 'done') throw new Error(`GIF: ${gif.status === 'error' ? gif.message : 'cancelled'}`)
  log(`GIF ${gifPlan.width} x ${gifPlan.height}, ${gifPlan.frameCount} frames at ${gifPlan.fps} fps, ${Math.round(gif.blob.size / 1024)} KB`)

  const previewBig = previewFrames(scene, images, 1, mp4Ms)
  const previewSmall = previewFrames(scene, images, gifPlan.width / scene.width, gifMs)
  // the control: the preview one MP4 frame later, so the numbers show what "one frame off" would look like
  const previewNext = previewFrames(scene, images, 1, mp4Ms.map((t) => t + 1000 / MP4_FPS))
  const fromMp4 = await mp4Frames(mp4.blob, mp4Plan.width, mp4Plan.height, mp4N, MP4_FPS)
  const fromGif = await gifFrames(gif.blob, gifPlan.width, gifPlan.height, gifN)

  const results = []
  for (let i = 0; i < moments.length; i++) {
    const m = moments[i]
    const pb = previewBig[i]
    const ps = previewSmall[i]
    const v = fromMp4[i]
    const g = fromGif[i]
    if (!m || !pb || !ps || !v || !g) continue
    const mp4Diff = difference(pb, v)
    const gifDiff = difference(ps, g)
    const next = previewNext[i]
    const oneFrameOff = next ? difference(next, v) : null
    results.push({ moment: m.label, ms: Math.round(mp4Ms[i] ?? 0), mp4Frame: mp4N[i], gifFrame: gifN[i], mp4: mp4Diff, gif: gifDiff, oneFrameOff })
    await savePair(`${prefix}${i + 1}-${Math.round(mp4Ms[i] ?? 0)}ms`, `${m.label} · ${((mp4Ms[i] ?? 0) / 1000).toFixed(3)} s`, [
      { label: 'preview', img: pb },
      { label: `MP4 frame ${mp4N[i]} · mean ${mp4Diff.mean}`, img: v },
      { label: `GIF frame ${gifN[i]} · mean ${gifDiff.mean}`, img: g },
    ])
  }
  log(JSON.stringify(results, null, 1))
  document.title = `EC:${JSON.stringify(results)}`
}

main().catch((e: unknown) => {
  const message = e instanceof Error ? e.message : String(e)
  log(`failed: ${message}`)
  document.title = `EC-FAILED:${message}`
})
