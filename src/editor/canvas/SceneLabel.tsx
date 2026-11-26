import { useState } from 'react'
import type { CSSProperties } from 'react'
import { figma } from '../figma'

/** The longest scene name (the store keeps 40). */
const MAX_NAME = 40

/**
 * A scene's name above its top-left corner, like a Figma frame's (Figma 324:7572 active, 324:8047 the others): the film icon
 * and the name, white Semi Bold 12 on the active scene, grey Medium 12 on the others. A click on another scene's name makes
 * it active; a double-click renames the scene in place (Enter or leaving keeps it, Escape cancels).
 */
export function SceneLabel({ id, name, active, style, onPick, onRename }: { id: string; name: string; active: boolean; style: CSSProperties; onPick: () => void; onRename: (name: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const done = (keep: boolean) => {
    if (keep && draft !== null && draft.trim()) onRename(draft)
    setDraft(null)
  }
  return (
    <div className={active ? 'dm-stage__label dm-stage__label--on' : 'dm-stage__label'} style={style} data-scene={id}>
      <img src={figma.sceneFilm} alt="" width={14} height={14} />
      {draft === null ? (
        <button
          type="button"
          className="dm-stage__name"
          aria-label={active ? `${name}, the scene being edited. Double-click to rename` : `${name}: make this the scene being edited. Double-click to rename`}
          aria-current={active ? 'true' : undefined}
          onClick={() => !active && onPick()}
          onDoubleClick={() => setDraft(name)}
          onKeyDown={(e) => {
            if (e.key === 'F2') setDraft(name)
          }}
        >
          {name}
        </button>
      ) : (
        <input
          className="dm-stage__rename"
          aria-label="Scene name"
          value={draft}
          maxLength={MAX_NAME}
          autoFocus
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => done(true)}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') done(true)
            if (e.key === 'Escape') done(false)
          }}
        />
      )}
    </div>
  )
}
