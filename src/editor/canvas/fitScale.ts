export interface Size {
  width: number
  height: number
}

/** The area the scene preview may use, in CSS pixels. */
export const DEFAULT_BOX: Size = { width: 760, height: 540 }

/** How much to shrink the scene to fit the box. Never above 1, so the picture is never stretched. */
export function fitScale(scene: Size, box: Size): number {
  if (!(scene.width > 0) || !(scene.height > 0) || !(box.width > 0) || !(box.height > 0)) return 1
  return Math.min(1, box.width / scene.width, box.height / scene.height)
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
