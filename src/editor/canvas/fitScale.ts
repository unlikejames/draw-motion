export interface Size {
  width: number
  height: number
}

/** The area the scene preview may use when the browser cannot measure it, in CSS pixels. */
export const DEFAULT_BOX: Size = { width: 736, height: 700 }

/** Figma frame 02 shows a 1920 x 1080 scene at 658 x 370. That is the biggest the preview is drawn (never stretched). */
export const REFERENCE_SCALE = 658 / 1920

/**
 * How much to shrink the scene so it fits the box, never above `maxScale`.
 * At the Figma window size the scene is 658 wide; in a shorter window it shrinks to keep clear of the bars.
 */
export function fitScale(scene: Size, box: Size, maxScale = 1): number {
  if (!(scene.width > 0) || !(scene.height > 0) || !(box.width > 0) || !(box.height > 0)) return maxScale
  return Math.min(maxScale, box.width / scene.width, box.height / scene.height)
}

export interface Point2 {
  x: number
  y: number
}

/** A pointer position on the page, to a position in the scene. `origin` is the canvas's top-left corner on the page. */
export function clientToScene(client: Point2, origin: Point2, scale: number): Point2 {
  return { x: (client.x - origin.x) / scale, y: (client.y - origin.y) / scale }
}

export function sceneToClient(point: Point2, origin: Point2, scale: number): Point2 {
  return { x: origin.x + point.x * scale, y: origin.y + point.y * scale }
}
