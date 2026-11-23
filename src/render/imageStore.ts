/** An image that is ready to draw. */
export interface ImageEntry {
  source: CanvasImageSource
  width: number
  height: number
}

/** Holds loaded images by id. A missing id is normal: the renderer draws a placeholder. */
export class ImageStore {
  private readonly images = new Map<string, ImageEntry>()

  set(id: string, entry: ImageEntry): void {
    this.images.set(id, entry)
  }

  get(id: string): ImageEntry | undefined {
    return this.images.get(id)
  }

  has(id: string): boolean {
    return this.images.has(id)
  }

  delete(id: string): void {
    this.images.delete(id)
  }
}

type BitmapMaker = (blob: Blob) => Promise<{ width: number; height: number } & CanvasImageSource>

/**
 * Decodes an image file in the browser. Nothing is uploaded anywhere.
 * `make` is only swapped out in tests.
 */
export async function loadImageEntry(blob: Blob, make: BitmapMaker = (b) => createImageBitmap(b)): Promise<ImageEntry> {
  const bitmap = await make(blob)
  return { source: bitmap, width: bitmap.width, height: bitmap.height }
}
