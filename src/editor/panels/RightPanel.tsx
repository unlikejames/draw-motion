import { removePaths } from '../../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { PathPanel } from './PathCard'
import { ObjectPanel, hasCard } from './ObjectCard'
import { SceneCard } from './SceneCard'
import { Squircle } from '../../ui/Squircle'
import { groupSelection } from '../objectActions'
import { useSceneFocused } from '../sceneFocus'

/** The title of the group card. */
export function groupTitle(count: number, objects = false): string {
  return `${count} ${objects ? 'objects' : 'paths'} selected`
}

/** Two or more paths selected (James, 2026-11-25): how many, Group when they can be grouped (⌘G), and one Delete for all of them (one undo step). */
function GroupCard({ ids }: { ids: readonly string[] }) {
  const store = useEditorStoreApi()
  const groupable = useEditor((s) => {
    const list = s.document.objects.filter((o) => ids.includes(o.pathId))
    return list.length > 1 && list.every((o) => o.kind !== 'group')
  })
  // objects on the spot have no path of their own to speak of
  const allSpot = useEditor((s) => ids.every((id) => s.document.paths.find((p) => p.id === id)?.spot === true))
  const remove = () => {
    const s = store.getState()
    s.edit(removePaths(ids))
    s.selectPath(null)
  }
  return (
    <Squircle as="section" className="dm-panel dm-pathpanel" aria-labelledby="dm-group-title">
      <div className="dm-pathpanel__header">
        <h2 id="dm-group-title" className="dm-pathpanel__title">
          {groupTitle(ids.length, allSpot)}
        </h2>
      </div>
      {groupable ? (
        <button type="button" className="dm-objcard__replace dm-groupcard__group" onClick={() => groupSelection(store)}>
          Group
        </button>
      ) : null}
      <button type="button" className="dm-groupcard__delete" onClick={remove}>
        Delete
      </button>
    </Squircle>
  )
}

/**
 * The right column: one panel about one thing (Figma 262:598). A selected path shows the Path panel; a pause point is
 * edited in its popover on the canvas, so the panel stays on the path. Several paths: the group card. Nothing selected:
 * the Scene card (Spec 4 task 11).
 */
export function RightPanel({ onEditWithAI }: { onEditWithAI?: () => void } = {}) {
  const selectedPathId = useEditor((s) => s.selectedPathId)
  const selectedPathIds = useEditor((s) => s.selectedPathIds)
  const exists = useEditor((s) => s.document.paths.some((p) => p.id === s.selectedPathId))
  const sceneFocused = useSceneFocused()
  const objectId = useEditor((s) => (hasCard(s.document.objects.find((o) => o.id === s.selectedObjectId)) ? s.selectedObjectId : null))
  return (
    <aside className="dm-right" aria-label="Settings for the selected path">
      {objectId !== null ? (
        <ObjectPanel objectId={objectId} />
      ) : selectedPathIds.length > 1 ? (
        <GroupCard ids={selectedPathIds} />
      ) : selectedPathId !== null && exists ? (
        <PathPanel pathId={selectedPathId} />
      ) : sceneFocused ? (
        <SceneCard onEditWithAI={onEditWithAI} />
      ) : null}
    </aside>
  )
}

