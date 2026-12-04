import type { Appearance, Path, Point, SpotMotion } from '../engine'
import type { Fill } from './fill'
import type { OutlineKind } from './shapes'

interface ObjectBase {
  id: string
  /** The path this object rides on. */
  pathId: string
  /**
   * When it is on screen and how it arrives, leaves and changes over its time there (the AI motion brain; the object
   * card's Appear / Leave section). Absent: always there, as in every older scene. Its ride along the path starts at `startAt`.
   */
  look?: Appearance
  /**
   * "On the spot" (James, 2026-12-02): a small loop it plays where it is (Spin, Breathe, Bob, Sway), alone or on top of its
   * ride along the path. Absent: none.
   */
  spot?: SpotMotion
  /** Extra turn in degrees, on top of the motion (Image, Shape and Text cards). Absent means 0. */
  rotation?: number
  /** True: turns along the path as it moves; false: stays upright. Absent: the path's own setting (older scenes). */
  faceDirection?: boolean
  /**
   * Bigger in the middle (James, 2026-12-04): its size when it passes the middle of the scene, 1 = the same size. It grows as
   * it comes towards the middle and shrinks again as it leaves, like a carousel. Absent: 1 (off).
   */
  middleSize?: number
  /**
   * Its name in the editor, set when it is added (James, 2026-11-25): a picture's cleaned-up file name, or a shape's type
   * with a number ("Star 2"). A text is named by its own words. Absent (older scenes): what it is. Never drawn.
   */
  name?: string
}

export type TextAlign = 'left' | 'center' | 'right'

/** The first four, then the 16 outlines of render/shapes.ts (James, 2 Dec). */
export type ShapeKind = 'circle' | 'square' | 'star' | 'triangle' | OutlineKind

/** What moves along a path. Its order among the objects of one path is its slot in the train. */
export type MotionObject =
  | (ObjectBase & { kind: 'image'; imageId: string; width: number; height: number })
  /** `size` is the width; `height` absent means as high as wide. A circle with another height is an oval. */
  | (ObjectBase & { kind: 'shape'; shape: ShapeKind; size: number; height?: number; fill: Fill })
  /** `fontFamily`: a Google Fonts family (Spec 4 task 9); absent means Inter (older scenes). */
  | (ObjectBase & {
      kind: 'text'
      text: string
      fontSize: number
      fontWeight: number
      /** A colour, or a linear gradient across the words (James, 2 Dec). */
      fill: Fill
      fontFamily?: string
      /** Italic (the templates' serif headlines). Absent: upright. */
      fontStyle?: 'italic'
      /** How the lines sit in the text's box. Absent: centre. */
      textAlign?: TextAlign
      /** The text wraps to lines no wider than this, in scene pixels. Absent: one line. */
      maxWidth?: number
      /** True: the letters follow the curve of its path, in one line (James, 2026-12-04). Absent: a straight block. */
      curve?: boolean
    })
  /**
   * A group (James, 2026-12-02): several objects that move, appear and loop as one. Each child sits at `at`, its centre's offset
   * from the group's centre in scene pixels. The children's own timing, path and on-the-spot settings are not used.
   */
  | (ObjectBase & { kind: 'group'; children: GroupChild[] })

/** An object inside a group, placed at `at` from the group's centre. */
export type GroupChild = Exclude<MotionObject, { kind: 'group' }> & { at: Point }

/** Scene size is the real pixel size of the exported video. */
export interface Scene {
  width: number
  height: number
  /** How long the scene lasts, in seconds (3-10). The clock of every object's look repeats at this. Absent: the longest path cycle. */
  duration?: number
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

/** Every picture an object list uses, groups included. */
export function imageIdsOf(objects: readonly MotionObject[]): string[] {
  const ids: string[] = []
  for (const o of objects) {
    if (o.kind === 'image') ids.push(o.imageId)
    else if (o.kind === 'group') ids.push(...imageIdsOf(o.children))
  }
  return ids
}
