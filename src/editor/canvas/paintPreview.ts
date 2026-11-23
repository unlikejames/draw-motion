import type { PoseCache } from '../../engine'
import type { Ctx2D } from '../../render/drawObject'
import type { ImageStore } from '../../render/imageStore'
import { renderScene } from '../../render/renderScene'
import type { Scene } from '../../render/scene'

export interface PreviewPaint {
  scene: Scene
  /** Moving time of the preview, in ms. */
  t: number
  hiddenPathIds: ReadonlySet<string>
  /** CSS pixels per scene pixel. */
  scale: number
  /** Real canvas pixels per CSS pixel (a dense screen has more than 1). */
  pixelRatio: number
  images: ImageStore
  cache: PoseCache
  /** The path being drawn: the other lines fade to 20% (Spec 3 sets it). */
  focusPathId?: string
}

/** Draws one moment of the preview: the same render function as export, with path lines on except for hidden paths. */
export function paintPreview(ctx: Ctx2D, p: PreviewPaint): void {
  renderScene(ctx, p.scene, p.t, {
    scale: p.scale * p.pixelRatio,
    guideScale: p.scale,
    showPaths: true,
    hiddenPathIds: p.hiddenPathIds,
    images: p.images,
    cache: p.cache,
    focusPathId: p.focusPathId,
  })
}
