/**
 * The seller's product photo as a small JPEG for the AI (29 Nov, James): at most 512 px on the longer side, quality 0.8,
 * as base64 without the "data:" prefix. It is sent to the AI so it can design around the real product (its colours, shape
 * and where it should sit), and to nobody else. Never throws: a photo that cannot be read is simply not sent.
 */
export const PHOTO_SIDE = 512

/** The size to draw a `width` x `height` picture at so its longer side is at most `side`. Never bigger than the picture. */
export function fitSide(width: number, height: number, side: number = PHOTO_SIDE): { width: number; height: number } {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const k = Math.min(1, side / Math.max(w, h))
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }
}

/** Anything the browser can draw, with its size. */
export type Drawable = CanvasImageSource & { width: number; height: number }

/** A JPEG of the picture, as base64, or undefined when this browser cannot make one. */
export async function drawableToJpeg(source: Drawable): Promise<string | undefined> {
  try {
    const { width, height } = fitSide(source.width, source.height)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined
    // a transparent photo (a cut-out product) goes on white, since a JPEG has no transparency
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(source, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8))
    if (!blob) return undefined
    const bytes = new Uint8Array(await blob.arrayBuffer())
    let binary = ''
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return btoa(binary)
  } catch {
    return undefined
  }
}

/** A JPEG of a photo file the seller picked. */
export async function fileToJpeg(file: Blob): Promise<string | undefined> {
  try {
    const bitmap = await createImageBitmap(file)
    const out = await drawableToJpeg(bitmap)
    bitmap.close()
    return out
  } catch {
    return undefined
  }
}
