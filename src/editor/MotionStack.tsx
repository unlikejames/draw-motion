import type { Path } from '../engine'
import { useEditor, useEditorStoreApi } from '../store/StoreContext'
import { figma } from './figma'
import { PathPreviewIcon } from './PathPreviewIcon'

function Handle() {
  return (
    <span className="dm-handle" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  )
}

interface RowProps {
  path: Path
  number: number
  selected: boolean
  hidden: boolean
  onSelect: () => void
  onToggleEye: () => void
}

/** One path in the Motion Stack: select it, or hide and show its line with the eye. */
export function MotionRow({ path, number, selected, hidden, onSelect, onToggleEye }: RowProps) {
  const name = `Path ${number}`
  return (
    <li className={['dm-row', selected ? 'dm-row--selected' : '', hidden ? 'dm-row--hidden' : ''].filter(Boolean).join(' ')} data-path-id={path.id}>
      <button type="button" className="dm-row__select" aria-label={name} aria-current={selected ? 'true' : undefined} onClick={onSelect}>
        <Handle />
        <PathPreviewIcon points={path.points} faded={hidden} />
      </button>
      <button
        type="button"
        className={hidden ? 'dm-eye dm-eye--hidden' : 'dm-eye'}
        aria-label={hidden ? 'Show path' : 'Hide path'}
        aria-pressed={hidden}
        title={hidden ? 'Show path' : 'Hide path'}
        onClick={onToggleEye}
      >
        <img src={hidden ? figma.eye.closed : figma.eye.open} alt="" width={20} height={20} />
      </button>
    </li>
  )
}

/** The empty card shown when the scene has no paths. */
function EmptyStack() {
  return (
    <div className="dm-empty">
      <strong>Um... nothing is moving yet!</strong>
      <p>Draw a motion path, then attach a motion object to create your first motion.</p>
    </div>
  )
}

/** The Motion Stack: every path of the scene, in order. */
export function MotionStack() {
  const store = useEditorStoreApi()
  const paths = useEditor((s) => s.document.paths)
  const selectedPathId = useEditor((s) => s.selectedPathId)
  const hiddenPathIds = useEditor((s) => s.hiddenPathIds)

  return (
    <section className="dm-stack" aria-labelledby="dm-stack-title">
      <h2 id="dm-stack-title" className="dm-panel__title">
        Motion Stack
      </h2>
      {paths.length === 0 ? (
        <EmptyStack />
      ) : (
        <ul className="dm-stack__list">
          {paths.map((path, index) => (
            <MotionRow
              key={path.id}
              path={path}
              number={index + 1}
              selected={path.id === selectedPathId}
              hidden={hiddenPathIds.has(path.id)}
              onSelect={() => store.getState().selectPath(path.id)}
              onToggleEye={() => store.getState().toggleHidden(path.id)}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
