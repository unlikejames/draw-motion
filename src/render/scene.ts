import type { Path } from '../engine'
import type { Fill } from './fill'

interface ObjectBase {
  id: string
  /** The path this object rides on. */
  pathId: string
  /** Extra turn in degrees, on top of the motion (Image, Shape and Text cards). Absent means 0. */
  rotation?: number
  /** True: turns along the path as it moves; false: stays upright. Absent: the path's own setting (older scenes). */
  faceDirection?: boolean
  /**
   * Its name in the editor, set when it is added (James, 2026-11-25): a picture's cleaned-up file name, or a shape's type
   * with a number ("Star 2"). A text is named by its own words. Absent (older scenes): what it is. Never drawn.
   */
  name?: string
}

export type ShapeKind = 'circle' | 'square' | 'star' | 'triangle'

/** What moves along a path. Its order among the objects of one path is its slot in the train. */
export type MotionObject =
  | (ObjectBase & { kind: 'image'; imageId: string; width: number; height: number })
  /** `size` is the width; `height` absent means as high as wide. A circle with another height is an oval. */
  | (ObjectBase & { kind: 'shape'; shape: ShapeKind; size: number; height?: number; fill: string })
  /** `fontFamily`: a Google Fonts family (Spec 4 task 9); absent means Inter (older scenes). */
  | (ObjectBase & { kind: 'text'; text: string; fontSize: number; fontWeight: number; fill: string; fontFamily?: string })

/** Scene size is the real pixel size of the exported video. */
export interface Scene {
  width: number
  height: number
  /** A colour, or a linear gradient (Scene card). */
  background: Fill
  paths: Path[]
  objects: MotionObject[]
}

export type FormatId = 'reel' | 'post' | 'wide'

/** Real pixel sizes for the three preset formats. */
export const FORMAT_SIZES: Record<FormatId, { width: number; height: number }> = {
  reel: { width: 1080, height: 1920 },
  // Post is 4:5 (James, 2026-11-26; Figma 312:5483), the tallest a feed post can be
  post: { width: 1080, height: 1350 },
  wide: { width: 1920, height: 1080 },
}

/** Objects on one path, in train order (slot 0 first). */
export function objectsOnPath(scene: Scene, pathId: string): MotionObject[] {
  return scene.objects.filter((o) => o.pathId === pathId)
}

/**
 * The scene without its hidden layers: the hidden paths and every object on them are left out.
 * The preview and the export both draw this, so a hidden layer shows up in neither. Everything else keeps its order.
 */
export function withoutHidden(scene: Scene, hiddenPathIds: ReadonlySet<string> | undefined): Scene {
  if (!hiddenPathIds || hiddenPathIds.size === 0) return scene
  return {
    ...scene,
    paths: scene.paths.filter((p) => !hiddenPathIds.has(p.id)),
    objects: scene.objects.filter((o) => !hiddenPathIds.has(o.pathId)),
  }
}
