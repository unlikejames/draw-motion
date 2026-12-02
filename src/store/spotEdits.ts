import type { Path, Point } from '../engine'
import type { GroupChild, MotionObject, Scene } from '../render/scene'
import type { SceneEdit } from './documentEdits'
import { MAX_OBJECTS_PER_PATH, clampObject } from './objectEdits'

/**
 * Objects on the spot and groups (James, 2026-12-02; Figma 510:9269). An object that stays where it is rides its own
 * one-point path (`spot: true`): the engine holds it still there, its line is never drawn, and its row in the Paths list is
 * named after it so it keeps its place in the layer order.
 */

/** True for a path made for one object on the spot. */
export function isSpotPath(path: Pick<Path, 'spot'> | undefined): boolean {
  return path?.spot === true
}

/** A one-point path at `at`: what an object on the spot rides. */
export function spotPathAt(id: string, at: Point, name?: string): Path {
  return {
    id,
    points: [{ x: at.x, y: at.y }, { x: at.x, y: at.y }],
    pauses: [],
    feel: 'steady',
    motion: { speed: 50, spacing: 0, loop: true, reverse: false, faceDirection: false, smoothness: 0 },
    spot: true,
    ...(name ? { name } : {}),
  }
}

/** The first `path-<n>` ids not used in the scene. */
export function freePathIds(scene: Pick<Scene, 'paths'>, count: number): string[] {
  const used = new Set(scene.paths.map((p) => p.id))
  const ids: string[] = []
  for (let n = 1; ids.length < count; n++) if (!used.has(`path-${n}`)) ids.push(`path-${n}`)
  return ids
}

/** The first `obj-<n>` ids not used in the scene (groups' children included). */
export function freeObjectIds(scene: Pick<Scene, 'objects'>, count: number): string[] {
  const used = new Set<string>()
  const walk = (list: readonly MotionObject[]) => {
    for (const o of list) {
      used.add(o.id)
      if (o.kind === 'group') walk(o.children)
    }
  }
  walk(scene.objects)
  const ids: string[] = []
  for (let n = 1; ids.length < count; n++) if (!used.has(`obj-${n}`)) ids.push(`obj-${n}`)
  return ids
}

/** Spot paths that no longer carry an object are taken out (they mean nothing on their own). */
function dropEmptySpots(scene: Scene): Scene {
  const used = new Set(scene.objects.map((o) => o.pathId))
  const paths = scene.paths.filter((p) => !p.spot || used.has(p.id))
  return paths.length === scene.paths.length ? scene : { ...scene, paths }
}

/** A new object that stays on the spot at `at`: its one-point path goes on top of the layer order. */
export function addOnTheSpot(object: MotionObject, at: Point, pathId: string, name?: string): SceneEdit {
  return (scene) => {
    if (scene.paths.some((p) => p.id === pathId) || scene.objects.some((o) => o.id === object.id)) return scene
    const path = spotPathAt(pathId, at, name)
    return { ...scene, paths: [path, ...scene.paths], objects: [...scene.objects, clampObject({ ...object, pathId })] }
  }
}

/**
 * Puts the object on another path, at the end of its train ("Put on a path", "Move to another path"). Its old spot path goes.
 * Same scene when the path is missing, full, or already its own.
 */
export function putOnPath(objectId: string, pathId: string): SceneEdit {
  return (scene) => {
    const object = scene.objects.find((o) => o.id === objectId)
    const target = scene.paths.find((p) => p.id === pathId)
    if (!object || !target || object.pathId === pathId || target.spot) return scene
    if (scene.objects.filter((o) => o.pathId === pathId).length >= MAX_OBJECTS_PER_PATH) return scene
    // it leaves its place in the old train and joins the end of the new one
    const rest = scene.objects.filter((o) => o.id !== objectId)
    return dropEmptySpots({ ...scene, objects: [...rest, { ...object, pathId }] })
  }
}

/** Takes the object off its path and leaves it at `at` ("Keep it on the spot"). Same scene when it is already on the spot. */
export function keepOnTheSpot(objectId: string, at: Point, pathId: string, name?: string): SceneEdit {
  return (scene) => {
    const object = scene.objects.find((o) => o.id === objectId)
    if (!object || scene.paths.find((p) => p.id === object.pathId)?.spot || scene.paths.some((p) => p.id === pathId)) return scene
    const path = spotPathAt(pathId, at, name)
    return { ...scene, paths: [path, ...scene.paths], objects: scene.objects.map((o) => (o.id === objectId ? { ...o, pathId } : o)) }
  }
}

/** Moves a spot path (and so its object) so it sits at `at`. */
export function moveSpotTo(pathId: string, at: Point): SceneEdit {
  return (scene) => {
    const path = scene.paths.find((p) => p.id === pathId)
    if (!path?.spot) return scene
    return { ...scene, paths: scene.paths.map((p) => (p.id === pathId ? { ...p, points: [{ ...at }, { ...at }] } : p)) }
  }
}

/**
 * Groups objects (⌘G): they become one group on the spot at the middle of their boxes, each child keeping where it is now
 * (`centres`: each object's centre as drawn at this moment). The group takes the place of the top-most one in the layer order.
 * Needs two or more objects that are not groups themselves; otherwise the same scene.
 */
export function groupObjects(objectIds: readonly string[], centres: ReadonlyMap<string, Point>, groupId: string, pathId: string, name: string): SceneEdit {
  return (scene) => {
    const members = scene.objects.filter((o) => objectIds.includes(o.id) && centres.has(o.id))
    if (members.length < 2 || scene.paths.some((p) => p.id === pathId) || scene.objects.some((o) => o.id === groupId)) return scene
    const flat = members.flatMap((m) => (m.kind === 'group' ? [] : [m]))
    if (flat.length !== members.length) return scene
    const pts = flat.map((m) => centres.get(m.id) as Point)
    const centre = { x: (Math.min(...pts.map((p) => p.x)) + Math.max(...pts.map((p) => p.x))) / 2, y: (Math.min(...pts.map((p) => p.y)) + Math.max(...pts.map((p) => p.y))) / 2 }
    const children: GroupChild[] = flat.map((m) => {
      const c = centres.get(m.id) as Point
      const { look: _l, spot: _s, faceDirection: _f, ...rest } = m
      void _l
      void _s
      void _f
      return { ...(rest as typeof m), at: { x: c.x - centre.x, y: c.y - centre.y } }
    })
    const group: MotionObject = { id: groupId, pathId, kind: 'group', name, children }
    // the group goes where the top-most member was: its path's place in the layer order
    const topIndex = Math.min(...flat.map((m) => scene.paths.findIndex((p) => p.id === m.pathId)).filter((i) => i >= 0))
    const paths = [...scene.paths]
    paths.splice(Number.isFinite(topIndex) ? topIndex : 0, 0, spotPathAt(pathId, centre, name))
    const objects = [...scene.objects.filter((o) => !objectIds.includes(o.id)), group]
    return dropEmptySpots({ ...scene, paths, objects })
  }
}

/**
 * Ungroups (⇧⌘G): every child becomes an object on the spot where it is drawn now (`at` is the group's centre at this moment),
 * with the group's turn and size left out. Same scene when it is not a group.
 */
export function ungroup(groupId: string, at: Point, newPathIds: readonly string[]): SceneEdit {
  return (scene) => {
    const group = scene.objects.find((o) => o.id === groupId)
    if (!group || group.kind !== 'group' || newPathIds.length < group.children.length) return scene
    if (newPathIds.some((id) => scene.paths.some((p) => p.id === id))) return scene
    const index = scene.paths.findIndex((p) => p.id === group.pathId)
    const newPaths = group.children.map((c, k) => spotPathAt(newPathIds[k] as string, { x: at.x + c.at.x, y: at.y + c.at.y }, c.name))
    const freed = group.children.map((c, k): MotionObject => {
      const { at: _a, ...rest } = c
      void _a
      return { ...rest, pathId: newPathIds[k] as string } as MotionObject
    })
    const paths = [...scene.paths]
    // the last child draws on top, so it takes the top place (the first row of the Paths list draws on top)
    paths.splice(index >= 0 ? index : 0, 0, ...newPaths.reverse())
    const objects = [...scene.objects.filter((o) => o.id !== groupId), ...freed]
    return dropEmptySpots({ ...scene, paths, objects })
  }
}

/** Changes one object inside a group (its colour, words, shape or loop). Same scene when either is missing. */
export function updateChild(groupId: string, childId: string, patch: { text?: string; fill?: string; spot?: GroupChild['spot']; name?: string }): SceneEdit {
  return (scene) => {
    const group = scene.objects.find((o) => o.id === groupId)
    if (!group || group.kind !== 'group' || !group.children.some((c) => c.id === childId)) return scene
    const children = group.children.map((c) => (c.id === childId ? ({ ...c, ...patch } as GroupChild) : c))
    return { ...scene, objects: scene.objects.map((o) => (o.id === groupId ? { ...group, children } : o)) }
  }
}
