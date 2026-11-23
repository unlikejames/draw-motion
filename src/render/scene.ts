import type { Path } from '../engine'

interface ObjectBase {
  id: string
  /** The path this object rides on. */
  pathId: string
}

export type ShapeKind = 'circle' | 'square' | 'star'

/** What moves along a path. Its order among the objects of one path is its slot in the train. */
export type MotionObject =
  | (ObjectBase & { kind: 'image'; imageId: string; width: number; height: number })
  | (ObjectBase & { kind: 'shape'; shape: ShapeKind; size: number; fill: string })
  | (ObjectBase & { kind: 'text'; text: string; fontSize: number; fontWeight: number; fill: string })

/** Scene size is the real pixel size of the exported video. */
export interface Scene {
  width: number
  height: number
  background: string
  paths: Path[]
  objects: MotionObject[]
}

export type FormatId = 'reel' | 'post' | 'wide'

/** Real pixel sizes for the three preset formats. */
export const FORMAT_SIZES: Record<FormatId, { width: number; height: number }> = {
  reel: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1080 },
  wide: { width: 1920, height: 1080 },
}

/** Objects on one path, in train order (slot 0 first). */
export function objectsOnPath(scene: Scene, pathId: string): MotionObject[] {
  return scene.objects.filter((o) => o.pathId === pathId)
}
