import type { Point } from '../engine'
import type { MotionObject } from '../render/scene'
import type { EditorStore } from '../store/editorStore'
import { pathName, pathNumberIndex, removePaths } from '../store/documentEdits'
import { addOnTheSpot, freeObjectIds, freePathIds, groupObjects, keepOnTheSpot, putOnPath, ungroup } from '../store/spotEdits'
import { objectBox } from './draw/objectBox'
import { objectLabel, objectNames, GROUP_NAME } from './objectLabel'
import { getPlayhead } from './playhead'
import { learnedPutOnPath } from './pathHint'

/**
 * What the right-click menus, the cards and ⌘G / ⇧⌘G do (James, 2026-12-02; Figma 510:9269). Each is one undo step and
 * acts on where things are drawn at this moment of the preview.
 */
type Api = { getState: () => EditorStore }

/** Where the object is drawn now (its centre), or null. */
export function centreNow(api: Api, objectId: string): Point | null {
  const b = objectBox(api.getState().document, objectId, getPlayhead(), 1)
  return b ? b.center : null
}

/** True when the object stays on the spot (rides a one-point path made for it). */
export function isOnTheSpot(api: Api, objectId: string): boolean {
  const s = api.getState()
  const object = s.document.objects.find((o) => o.id === objectId)
  return s.document.paths.find((p) => p.id === object?.pathId)?.spot === true
}

/** The paths an object can be put on: every real path (not the spot ones), with its name as the Paths list shows it. */
export function pathChoices(api: Api, except?: string): { id: string; name: string; points: readonly Point[] }[] {
  const paths = api.getState().document.paths
  return paths.flatMap((p) => (p.spot || p.id === except ? [] : [{ id: p.id, name: pathName(p, pathNumberIndex(paths, p)), points: p.points }]))
}

export function putObjectOnPath(api: Api, objectId: string, pathId: string): void {
  learnedPutOnPath()
  const s = api.getState()
  s.edit(putOnPath(objectId, pathId))
  s.selectObject(objectId)
}

export function keepObjectOnTheSpot(api: Api, objectId: string): void {
  const s = api.getState()
  const at = centreNow(api, objectId)
  const object = s.document.objects.find((o) => o.id === objectId)
  if (!at || !object) return
  const [pathId] = freePathIds(s.document, 1)
  s.edit(keepOnTheSpot(objectId, at, pathId as string, objectNames(s.document.objects).get(objectId) ?? objectLabel(object)))
  s.selectObject(objectId)
}

/** The objects the current selection stands for: the selected object, or every object on the selected paths. */
export function selectedObjects(api: Api): MotionObject[] {
  const s = api.getState()
  if (s.selectedObjectId !== null) return s.document.objects.filter((o) => o.id === s.selectedObjectId)
  return s.document.objects.filter((o) => s.selectedPathIds.includes(o.pathId))
}

/** True when ⌘G can group what is selected: two or more objects, none a group. */
export function canGroup(api: Api): boolean {
  const list = selectedObjects(api)
  return list.length > 1 && list.every((o) => o.kind !== 'group')
}

/** ⌘G: the selected objects become one group on the spot; the group is selected. */
export function groupSelection(api: Api): boolean {
  if (!canGroup(api)) return false
  const s = api.getState()
  const members = selectedObjects(api)
  const centres = new Map<string, Point>()
  for (const m of members) {
    const c = centreNow(api, m.id)
    if (c) centres.set(m.id, c)
  }
  const [groupId] = freeObjectIds(s.document, 1)
  const [pathId] = freePathIds(s.document, 1)
  const before = s.document
  s.edit(groupObjects(members.map((m) => m.id), centres, groupId as string, pathId as string, GROUP_NAME))
  if (api.getState().document === before) return false
  api.getState().selectObject(groupId as string)
  return true
}

/** ⇧⌘G: the selected group comes apart; its objects stay where they are, on the spot. */
export function ungroupSelection(api: Api, groupId = api.getState().selectedObjectId): boolean {
  const s = api.getState()
  const group = s.document.objects.find((o) => o.id === groupId)
  if (!group || group.kind !== 'group') return false
  const at = centreNow(api, group.id)
  if (!at) return false
  s.edit(ungroup(group.id, at, freePathIds(s.document, group.children.length)))
  api.getState().selectPath(null)
  return true
}

/** Delete: the selected object (with its spot path), or every selected path. */
export function deleteSelection(api: Api): void {
  const s = api.getState()
  if (s.selectedObjectId !== null) s.removeObject(s.selectedObjectId)
  else if (s.selectedPathIds.length > 0) s.edit(removePaths(s.selectedPathIds))
  api.getState().selectPath(null)
}

/** A new object on the spot at `at` (the empty-canvas menu); it is selected. */
export function addOnTheSpotAt(api: Api, object: MotionObject, at: Point): boolean {
  const s = api.getState()
  const [pathId] = freePathIds(s.document, 1)
  const before = s.document
  s.edit(addOnTheSpot(object, at, pathId as string, object.name ?? objectLabel(object)))
  if (api.getState().document === before) return false
  api.getState().selectObject(object.id)
  return true
}

/** "Put on a path" with several selected: each one joins the end of that path's train, in one undo step. */
export function putSelectionOnPath(api: Api, pathId: string): void {
  learnedPutOnPath()
  const list = selectedObjects(api)
  const s = api.getState()
  s.beginGesture()
  for (const o of list) api.getState().edit(putOnPath(o.id, pathId))
  api.getState().endGesture()
  api.getState().selectPath(pathId)
}

/** The object waiting for the next drawn path ("Draw a new path"), or null. */
let waitingForPath: string | null = null

/** "Put on a path › Draw a new path" (James, 2026-12-02): switches to Draw; the next line drawn takes this object. */
export function drawPathFor(api: Api, objectId: string): void {
  learnedPutOnPath()
  waitingForPath = objectId
  api.getState().setTool('freehand')
}

/** Called when a path has just been drawn: the waiting object (if any) goes onto it and is selected. */
export function takeWaitingObject(api: Api, pathId: string): void {
  const objectId = waitingForPath
  waitingForPath = null
  if (!objectId || !api.getState().document.objects.some((o) => o.id === objectId)) return
  api.getState().edit(putOnPath(objectId, pathId))
  api.getState().selectObject(objectId)
}

/** Drawing was given up (another tool picked): nothing is waiting any more. */
export function forgetWaitingObject(): void {
  waitingForPath = null
}
