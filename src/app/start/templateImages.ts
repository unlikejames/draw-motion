import type { ImageStore } from '../../render/imageStore'
import { TEMPLATE_IMAGES } from '../../templates/images'

type ImageMaker = (src: string) => Promise<{ width: number; height: number } & CanvasImageSource>

function decodeInBrowser(src: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.src = src
  return img.decode().then(() => img)
}

/**
 * Puts the template pictures (all, or only `ids`) into a picture store, from the files that ship with the app. A picture that
 * cannot be decoded is left out (the canvas draws its placeholder). `make` is only swapped out in tests.
 */
export async function loadTemplateImages(images: ImageStore, ids?: readonly string[], make: ImageMaker = decodeInBrowser): Promise<void> {
  const wanted = Object.values(TEMPLATE_IMAGES).filter((i) => !ids || ids.includes(i.id))
  await Promise.all(
    wanted.map(async (i) => {
      if (images.has(i.id)) return
      try {
        const source = await make(i.url)
        images.set(i.id, { source, width: i.width, height: i.height })
      } catch {
        // left out: the placeholder shows
      }
    }),
  )
}
