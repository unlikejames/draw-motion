import type { MotionObject, ShapeKind } from '../render/scene'
import { OUTLINES, isOutline } from '../render/shapes'

/** A name that cannot be read (an empty file name, say) becomes this. */
export const PICTURE_NAME = 'Photo'

const capital = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

/** "Star", "Circle": a shape's type in plain words. */
export function shapeName(shape: ShapeKind): string {
  return isOutline(shape) ? OUTLINES[shape].name : capital(shape)
}

/**
 * A picture's name from its file name (James, 2026-11-25): "sneaker-orange.png" becomes "Sneaker orange". The ending goes,
 * dashes, underscores and dots become spaces, the first letter is a capital. Nothing left: "Photo".
 */
export function nameFromFileName(fileName: string): string {
  const base = fileName.replace(/\.[a-z0-9]{1,5}$/i, '')
  const words = base.replace(/[-_.]+/g, ' ').replace(/\s+/g, ' ').trim()
  return words ? capital(words) : PICTURE_NAME
}

/** A text's name is its own words, on one line. No words: "Text". */
export function textName(text: string): string {
  const words = text.replace(/\s+/g, ' ').trim()
  return words || 'Text'
}

/** What a group is called until it is renamed. */
export const GROUP_NAME = 'Group'

/** The name of one object on its own: its stored name, or what it is. */
export function objectLabel(object: MotionObject): string {
  if (object.name) return object.name
  if (object.kind === 'text') return textName(object.text)
  if (object.kind === 'group') return GROUP_NAME
  return object.kind === 'image' ? PICTURE_NAME : shapeName(object.shape)
}

/**
 * The next free name for a new shape of this type: "Star", then "Star 2", "Star 3" (the lowest number not yet used by an
 * object of the scene).
 */
export function nextShapeName(objects: readonly MotionObject[], shape: ShapeKind): string {
  const base = shapeName(shape)
  const used = new Set(objects.map(objectLabel))
  if (!used.has(base)) return base
  let n = 2
  while (used.has(`${base} ${n}`)) n++
  return `${base} ${n}`
}

/**
 * Every object's name, by id. Shapes from before names were kept (no stored name) are numbered in scene order, so two stars
 * read "Star" and "Star 2".
 */
export function objectNames(objects: readonly MotionObject[]): Map<string, string> {
  const names = new Map<string, string>()
  const taken = objects.filter((o) => o.kind === 'image' || o.kind === 'text' || o.name).map(objectLabel)
  for (const object of objects) {
    if (object.kind === 'shape' && !object.name) {
      const so = [...taken, ...names.values()]
      const base = shapeName(object.shape)
      let name = base
      for (let n = 2; so.includes(name); n++) name = `${base} ${n}`
      names.set(object.id, name)
    } else {
      names.set(object.id, objectLabel(object))
    }
  }
  return names
}
