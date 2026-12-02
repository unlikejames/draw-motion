import { readableOn } from '../ai/plan'
import type { Fill } from '../render/fill'
import type { MotionObject, Scene, ShapeKind } from '../render/scene'
import { nameFromFileName, nextShapeName } from '../editor/objectLabel'
import type { SceneEdit } from './documentEdits'
import { shapeAspect } from '../render/shapes'

/** A path carries at most this many objects (R3.7: rows of four, up to 12). */
export const MAX_OBJECTS_PER_PATH = 12
/** Sizes an object may have, in scene units (R4.3, R5.2): sides 8 to 4096, text 8 to 400. */
export const MIN_SIDE = 8
export const MAX_SIDE = 4096
export const MIN_FONT_SIZE = 8
export const MAX_FONT_SIZE = 800
/** A text is one line of at most this many letters (R5.3). */
export const MAX_TEXT_LENGTH = 40
/** A new picture's longer side is this share of the scene's shorter side (R3.2). */
export const NEW_IMAGE_SHARE = 0.25
/** New shapes and texts (R3.3, R3.4). */
export const NEW_SHAPE_FILL = '#6366F1'
export const NEW_TEXT = { text: 'Text', fontSize: 48, fontWeight: 700, fill: '#17121F', fontFamily: 'Poppins' } as const

const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo)

/** Degrees in (-180, 180]. */
function wrap(deg: number): number {
  let d = deg % 360
  if (d <= -180) d += 360
  if (d > 180) d -= 360
  return d
}

/**
 * The object with every number in range: sides 8 to 4096 (a picture keeps its proportions), text 8 to 400 and at most 40
 * letters on one line, rotation in (-180, 180] (0 is left out).
 */
export function clampObject(o: MotionObject): MotionObject {
  let next: MotionObject
  if (o.kind === 'image') {
    const w = o.width > 0 ? o.width : MIN_SIDE
    const h = o.height > 0 ? o.height : MIN_SIDE
    // too big: shrink so the longer side is 4096; too small: grow so the shorter side is 8 (never past 4096)
    const long = Math.max(w, h)
    const short = Math.min(w, h)
    const f = long > MAX_SIDE ? MAX_SIDE / long : short < MIN_SIDE ? Math.min(MIN_SIDE / short, MAX_SIDE / long) : 1
    next = { ...o, width: w * f, height: h * f }
  } else if (o.kind === 'group') {
    const children = o.children.map((c) => ({ ...(clampObject(c) as typeof c), at: c.at }))
    next = children.every((c, k) => c === o.children[k]) ? o : { ...o, children }
  } else if (o.kind === 'shape') {
    next = { ...o, size: clamp(o.size, MIN_SIDE, MAX_SIDE) }
    if (o.height !== undefined) next = { ...next, height: clamp(o.height, MIN_SIDE, MAX_SIDE) }
  } else {
    const text = o.text.replace(/[\r\n]+/g, ' ').slice(0, MAX_TEXT_LENGTH)
    next = { ...o, text, fontSize: clamp(o.fontSize, MIN_FONT_SIZE, MAX_FONT_SIZE) }
  }
  if (next.rotation !== undefined) {
    const r = Number.isFinite(next.rotation) ? wrap(next.rotation) : 0
    if (r === 0) {
      const { rotation: _r, ...rest } = next
      void _r
      next = rest as MotionObject
    } else next = { ...next, rotation: r }
  }
  return JSON.stringify(next) === JSON.stringify(o) ? o : next
}

/** True when another object may go on this path. */
export function canAddObject(scene: Scene, pathId: string): boolean {
  return scene.paths.some((p) => p.id === pathId) && scene.objects.filter((o) => o.pathId === pathId).length < MAX_OBJECTS_PER_PATH
}

/**
 * Adds the object at the end of its path's train (its place in the spacing order is after every object already on that
 * path). Same scene when the path is missing or full, or the id is taken.
 */
export function addObject(object: MotionObject): SceneEdit {
  return (scene) => {
    if (!canAddObject(scene, object.pathId) || scene.objects.some((o) => o.id === object.id)) return scene
    return { ...scene, objects: [...scene.objects, clampObject(object)] }
  }
}

/** Removes one object. Its pause holds go too. Same scene when it is not there. */
export function removeObject(objectId: string): SceneEdit {
  return (scene) => {
    if (!scene.objects.some((o) => o.id === objectId)) return scene
    const objects = scene.objects.filter((o) => o.id !== objectId)
    const paths = scene.paths.map((p) => {
      if (!p.pauses.some((q) => q.overrides && objectId in q.overrides)) return p
      return {
        ...p,
        pauses: p.pauses.map((q) => {
          if (!q.overrides || !(objectId in q.overrides)) return q
          const rest = { ...q.overrides }
          delete rest[objectId]
          if (Object.keys(rest).length > 0) return { ...q, overrides: rest }
          const plain = { ...q }
          delete plain.overrides
          return plain
        }),
      }
    })
    // an object on the spot takes its one-point path with it
    const used = new Set(objects.map((o) => o.pathId))
    return { ...scene, paths: paths.filter((p) => !p.spot || used.has(p.id)), objects }
  }
}

/** Fields a card may change. The id, kind and path stay. */
export type ObjectPatch = Partial<Omit<MotionObject, 'id' | 'kind' | 'pathId'>> & Record<string, unknown>

/** Changes some fields of one object, kept in range. Same scene when nothing changes. */
export function updateObject(objectId: string, patch: ObjectPatch): SceneEdit {
  return (scene) => {
    const index = scene.objects.findIndex((o) => o.id === objectId)
    const old = scene.objects[index]
    if (!old) return scene
    const { id: _i, kind: _k, pathId: _p, ...rest } = patch as Record<string, unknown>
    void _i
    void _k
    void _p
    const next = clampObject({ ...old, ...rest } as MotionObject)
    if (JSON.stringify(next) === JSON.stringify(old)) return scene
    return { ...scene, objects: scene.objects.map((o, k) => (k === index ? next : o)) }
  }
}

/** A new square in Blue (R3.3), named "Square", "Square 2"... Its size is a fifth of the scene's shorter side. */
export function newShapeObject(scene: Scene, pathId: string, id: string): MotionObject {
  const size = Math.round(Math.min(scene.width, scene.height) / 5)
  return clampObject({ id, pathId, kind: 'shape', shape: 'square', size, fill: NEW_SHAPE_FILL, name: nextShapeName(scene.objects, 'square') })
}

/**
 * A new text "Text" in Poppins Bold (R5.8), 48 (R3.4). Its colour is the dark #17121F when that reads on the scene's background
 * and white (or black) when it does not, so a new text is never lost on a dark scene (James, 29 Nov).
 */
export function newTextObject(pathId: string, id: string, background?: Fill): MotionObject {
  const colours = background === undefined ? [] : typeof background === 'string' ? [background] : [background.from, background.to]
  const fill = colours.length === 0 ? NEW_TEXT.fill : readableOn(NEW_TEXT.fill, colours)
  return { id, pathId, kind: 'text', ...NEW_TEXT, fill }
}

/** A new picture at its own proportions, its longer side a quarter of the scene's shorter side (R3.2), named from its file. */
export function newImageObject(scene: Scene, pathId: string, id: string, image: { imageId: string; width: number; height: number; fileName: string }): MotionObject {
  const long = Math.min(scene.width, scene.height) * NEW_IMAGE_SHARE
  const w = image.width > 0 ? image.width : 1
  const h = image.height > 0 ? image.height : 1
  const k = long / Math.max(w, h)
  return clampObject({ id, pathId, kind: 'image', imageId: image.imageId, width: w * k, height: h * k, name: nameFromFileName(image.fileName) })
}

/** An object id not used in the scene: "obj-1", "obj-2"... */
export function freeObjectId(scene: Scene): string {
  // a group's children keep their ids, so they count as used too
  const used = new Set(scene.objects.flatMap((o) => (o.kind === 'group' ? [o.id, ...o.children.map((c) => c.id)] : [o.id])))
  let n = scene.objects.length + 1
  while (used.has(`obj-${n}`)) n++
  return `obj-${n}`
}

/** The object made `s` times bigger (a group: every child and its place). Used where the kind does not matter. */
export function scaledBy(o: MotionObject, s: number): MotionObject {
  if (o.kind === 'image') return { ...o, width: o.width * s, height: o.height * s }
  if (o.kind === 'shape') return o.height === undefined ? { ...o, size: o.size * s } : { ...o, size: o.size * s, height: o.height * s }
  if (o.kind === 'text') return { ...o, fontSize: o.fontSize * s, ...(o.maxWidth !== undefined ? { maxWidth: o.maxWidth * s } : {}) }
  return { ...o, children: o.children.map((c) => ({ ...(scaledBy(c, s) as typeof c), at: { x: c.at.x * s, y: c.at.y * s } })) }
}

/**
 * Moves an object next to another on the same path (the Layers list): above it in the layer order (`up`: later in the
 * train, so it draws over it) or below it. Same scene when they are not on the same path.
 */
export function moveInTrain(objectId: string, targetId: string, up: boolean): SceneEdit {
  return (scene) => {
    const object = scene.objects.find((o) => o.id === objectId)
    const target = scene.objects.find((o) => o.id === targetId)
    if (!object || !target || object === target || object.pathId !== target.pathId) return scene
    const rest = scene.objects.filter((o) => o.id !== objectId)
    const at = rest.indexOf(target) + (up ? 1 : 0)
    return { ...scene, objects: [...rest.slice(0, at), object, ...rest.slice(at)] }
  }
}

/** A new shape made into `kind`: its name, and its own proportions (a pill starts wide, a drop tall). */
export function shapedAs(o: MotionObject, kind: ShapeKind, name: string): MotionObject {
  if (o.kind !== 'shape') return o
  const aspect = shapeAspect(kind)
  const rest = { ...o }
  delete rest.height
  return aspect === 1 ? { ...rest, shape: kind, name } : { ...rest, shape: kind, name, height: Math.round(o.size * aspect) }
}
