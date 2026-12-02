import type { PoseCache } from '../../engine'
import type { Ctx2D } from '../../render/drawObject'
import type { ImageStore } from '../../render/imageStore'
import { renderScene } from '../../render/renderScene'
import type { Scene } from '../../render/scene'

export interface PreviewPaint {
  scene: Scene
  /** The size of the whole workspace canvas, in canvas pixels. It is cleared first so a pan leaves no trails. */
  viewport?: { width: number; height: number }
  /** Where the scene's top-left corner is, in CSS pixels of the workspace. Default 0, 0. */
  origin?: { x: number; y: number }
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
  /** The selected pause point: its marker is drawn dark. */
  selectedPause?: { pathId: string; index: number } | null
  /** The selected paths: their lines come on top of the objects; the others stay under (James, 2026-11-27). */
  selectedPathIds?: readonly string[]
}

/** Draws one moment of the preview: the same render function as export, with path lines on except for hidden paths. */
export function paintPreview(ctx: Ctx2D, p: PreviewPaint): void {
  if (p.viewport) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, p.viewport.width, p.viewport.height)
  }
  renderScene(ctx, p.scene, p.t, {
    scale: p.scale * p.pixelRatio,
    guideScale: p.scale,
    origin: p.origin ? { x: p.origin.x * p.pixelRatio, y: p.origin.y * p.pixelRatio } : undefined,
    showPaths: true,
    hiddenPathIds: p.hiddenPathIds,
    images: p.images,
    cache: p.cache,
    focusPathId: p.focusPathId,
    selectedPause: p.selectedPause,
    raisedPathIds: p.selectedPathIds ? new Set(p.selectedPathIds) : undefined,
    pausesFor: p.selectedPathIds ? pausePaths(p.selectedPathIds, p.selectedPause) : undefined,
  })
}

/**
 * The paths whose pause points show (James, 2 Dec): like a path's line coming forward, its pauses show only while it (or an
 * object on it) is selected, or one of its pauses is.
 */
export function pausePaths(selectedPathIds: readonly string[], selectedPause?: { pathId: string } | null): Set<string> {
  const ids = new Set(selectedPathIds)
  if (selectedPause) ids.add(selectedPause.pathId)
  return ids
}
