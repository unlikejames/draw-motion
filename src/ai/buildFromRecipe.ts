/**
 * A recipe as a scene (Spec 5, R3.3), built only from the parts a person could pick by hand: the template at the size, the
 * preset path shape, the feel, pauses, text lines and the photo. Pure: no store, no DOM. Everything stays editable.
 */
import type { Path, PausePoint } from '../engine'
import { shapeForScene } from '../editor/draw/shapes'
import { nextPathId, pathFromCurve } from '../editor/draw/newPath'
import { selectionInk } from '../editor/colour'
import type { MotionObject, Scene } from '../render/scene'
import { buildTemplate } from '../templates/templates'
import { clampObject, freeObjectId, newImageObject, newTextObject } from '../store/objectEdits'
import type { Recipe } from './recipe'

/** How long each recipe pause holds, in seconds (the pause popover can change it). */
export const RECIPE_PAUSE_SECONDS = 1

export interface RecipePhoto {
  imageId: string
  width: number
  height: number
  fileName: string
}

export interface BuildOptions {
  /** A custom size from the size chip; absent means the recipe's size. */
  size?: { width: number; height: number }
  /** The product photo, already in the browser's picture library. */
  photo?: RecipePhoto
}

/** The recipe's path on `scene`: its preset shape in the middle, its feel, the template's own end holds plus the recipe's pauses. */
function recipePath(base: Path | undefined, recipe: Recipe, scene: Scene): Path {
  const curve = shapeForScene(recipe.path, scene)
  const fresh = pathFromCurve(base?.id ?? nextPathId(scene), curve.anchors, curve.closed)
  // the template's holds at the very start or end stay (Price-tag drop rests at the bottom); the recipe adds its own
  const ends = (base?.pauses ?? []).filter((p) => p.at <= 0 || p.at >= 1)
  const pauses: PausePoint[] = [...recipe.pauses.map((at) => ({ at, seconds: RECIPE_PAUSE_SECONDS })), ...ends].sort((a, b) => a.at - b.at)
  return {
    ...fresh,
    feel: recipe.feel,
    pauses,
    motion: base ? { ...base.motion } : fresh.motion,
    ...(base?.showLine === undefined ? {} : { showLine: base.showLine }),
  }
}

/** Text that shows on the scene's background: white on dark, the usual dark ink on light. */
function textFill(scene: Scene): string {
  return selectionInk(scene.background) === 'white' ? '#FFFFFF' : '#17121F'
}

export function buildFromRecipe(recipe: Recipe, opts: BuildOptions = {}): Scene {
  const template = buildTemplate(recipe.template, opts.size ?? recipe.size)
  const first = template.paths[0]
  const path = recipePath(first, recipe, template)
  let scene: Scene = { ...template, paths: [path, ...template.paths.slice(1)] }

  // text lines replace the template's texts in order; the rest ride on the recipe's path
  const lines = [...recipe.texts]
  let objects: MotionObject[] = scene.objects.map((o) => {
    if (o.kind !== 'text') return o
    const line = lines.shift()
    return line === undefined ? o : { ...o, text: line, name: line }
  })
  scene = { ...scene, objects }
  for (const line of lines) {
    const base = newTextObject(path.id, freeObjectId(scene))
    const text = base.kind === 'text' ? clampObject({ ...base, text: line, name: line, fill: textFill(scene) }) : base
    scene = { ...scene, objects: [...scene.objects, text] }
  }

  // the photo replaces the template's first picture at that picture's size, or rides on the path
  if (opts.photo) {
    const photo = opts.photo
    const at = scene.objects.findIndex((o) => o.kind === 'image')
    const added = newImageObject(scene, path.id, freeObjectId(scene), photo)
    objects = [...scene.objects]
    const old = objects[at]
    if (old && old.kind === 'image' && added.kind === 'image') {
      const long = Math.max(old.width, old.height)
      const k = long / Math.max(added.width, added.height)
      objects[at] = clampObject({ ...added, id: old.id, pathId: old.pathId, width: added.width * k, height: added.height * k })
    } else {
      objects.push(added)
    }
    scene = { ...scene, objects }
  }
  return scene
}
