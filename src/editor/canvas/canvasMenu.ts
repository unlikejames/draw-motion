import type { Point } from '../../engine'
import type { ShapeKind } from '../../render/scene'
import type { EditorStore } from '../../store/editorStore'
import { clampObject, freeObjectId, newShapeObject, newTextObject } from '../../store/objectEdits'
import { nextShapeName } from '../objectLabel'
import {
  addOnTheSpotAt,
  canGroup,
  deleteSelection,
  groupSelection,
  isOnTheSpot,
  keepObjectOnTheSpot,
  pathChoices,
  putObjectOnPath,
  putSelectionOnPath,
  ungroupSelection,
} from '../objectActions'
import type { MenuItem } from './ContextMenu'

type Api = { getState: () => EditorStore }

const SHAPES: { kind: ShapeKind; label: string }[] = [
  { kind: 'circle', label: 'Circle' },
  { kind: 'square', label: 'Square' },
  { kind: 'star', label: 'Star' },
  { kind: 'triangle', label: 'Triangle' },
]

const remove = (api: Api): MenuItem => ({ label: 'Delete', danger: true, onSelect: () => deleteSelection(api) })

/**
 * The right-click menu for what is selected now (Figma 510:9269). Only what fits is listed: a "Put on a path" with no path
 * to go to is left out, not dimmed. `at`: where the click was, in scene units. `addImage`: opens the file picker for a picture
 * there.
 */
export function canvasMenu(api: Api, at: Point, addImage: (at: Point) => void): MenuItem[] {
  const s = api.getState()
  const object = s.selectedObjectId === null ? undefined : s.document.objects.find((o) => o.id === s.selectedObjectId)

  if (object) {
    const spot = isOnTheSpot(api, object.id)
    const paths = pathChoices(api, object.pathId).map((p) => ({ label: p.name, onSelect: () => putObjectOnPath(api, object.id, p.id) }))
    const items: MenuItem[] = []
    if (object.kind === 'group') items.push({ label: 'Ungroup', onSelect: () => ungroupSelection(api, object.id) })
    if (paths.length > 0) items.push({ label: spot ? 'Put on a path' : 'Move to another path', submenu: paths })
    if (!spot) items.push({ label: 'Keep it on the spot', onSelect: () => keepObjectOnTheSpot(api, object.id) })
    return [...items, remove(api)]
  }

  if (s.selectedPathIds.length > 1) {
    const items: MenuItem[] = []
    if (canGroup(api)) items.push({ label: 'Group', onSelect: () => groupSelection(api) })
    const paths = pathChoices(api).filter((p) => !s.selectedPathIds.includes(p.id))
    if (paths.length > 0) items.push({ label: 'Put on a path', submenu: paths.map((p) => ({ label: p.name, onSelect: () => putSelectionOnPath(api, p.id) })) })
    return [...items, remove(api)]
  }

  const id = () => freeObjectId(api.getState().document)
  return [
    { label: 'Add image', onSelect: () => addImage(at) },
    { label: 'Add text', onSelect: () => addOnTheSpotAt(api, newTextObject('', id(), api.getState().document.background), at) },
    {
      label: 'Add shape',
      submenu: SHAPES.map((shape) => ({
        label: shape.label,
        onSelect: () => {
          const scene = api.getState().document
          const square = newShapeObject(scene, '', id())
          const made = square.kind === 'shape' ? clampObject({ ...square, shape: shape.kind, name: nextShapeName(scene.objects, shape.kind) }) : square
          addOnTheSpotAt(api, made, at)
        },
      })),
    },
  ]
}
