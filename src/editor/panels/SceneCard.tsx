import { useState } from 'react'
import type { KeyboardEvent } from 'react'
import { SCENE_GRADIENTS, fillCss, sameFill } from '../../render/fill'
import { clampSceneSide, setBackground, setSceneSize } from '../../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { Swatches } from './Swatches'
import { Squircle } from '../../ui/Squircle'

/** A size field (Figma 36:1583): 116 x 40, 16-4096; Enter or leaving the field keeps it; arrows step 1 (Shift: 10). */
function SideField({ label, value, onCommit }: { label: string; value: number; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (raw: string) => {
    setDraft(null)
    const n = clampSceneSide(Number(raw.replace(',', '.').trim()))
    if (raw.trim() !== '' && n !== null && n !== value) onCommit(n)
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      commit(e.currentTarget.value)
    } else if (e.key === 'Escape') {
      setDraft(null)
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      setDraft(null)
      const n = clampSceneSide(value + (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1))
      if (n !== null && n !== value) onCommit(n)
    }
  }
  const id = `dm-scene-${label.toLowerCase()}`
  return (
    <span className="dm-scenecard__side">
      <label htmlFor={id} className="dm-objcard__label dm-scenecard__label">
        {label}
      </label>
      <input
        id={id}
        className="dm-scenecard__input"
        inputMode="numeric"
        value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={onKey}
      />
    </span>
  )
}

/**
 * The Scene card (Figma 01 "Right Panel/Scene" 36:1576), shown with nothing selected: Width, Height with px, then Color: the
 * six solid swatches and Custom colour, and the seven gradients (R7). Each change is one undo step; a new size fits the
 * canvas again.
 */
export function SceneCard() {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const edit = store.getState().edit
  const resize = (w: number, h: number) => {
    const before = store.getState().document
    edit(setSceneSize(w, h))
    if (store.getState().document !== before) store.getState().setView(null)
  }
  const solid = typeof scene.background === 'string' ? scene.background : null
  return (
    <Squircle as="section" className="dm-panel dm-scenecard" aria-labelledby="dm-scene-title">
      <div className="dm-objcard__head">
        <h2 id="dm-scene-title" className="dm-objcard__title">
          Scene
        </h2>
      </div>
      <div className="dm-objcard__content">
        <div className="dm-scenecard__size">
          <SideField label="Width" value={scene.width} onCommit={(w) => resize(w, scene.height)} />
          <SideField label="Height" value={scene.height} onCommit={(h) => resize(scene.width, h)} />
          <span className="dm-scenecard__unit" aria-label="Pixels">
            px
          </span>
        </div>
        <Swatches value={solid} onPick={(fill) => edit(setBackground(fill))}>
          <div className="dm-swatches" role="radiogroup" aria-label="Gradients">
            {SCENE_GRADIENTS.map((g, i) => {
              const on = sameFill(scene.background, g)
              return (
                <button
                  key={`${g.from}-${g.to}`}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={`Gradient ${i + 1}`}
                  className={on ? 'dm-swatch dm-swatch--on' : 'dm-swatch'}
                  onClick={() => edit(setBackground(g))}
                >
                  <span className="dm-swatch__fill" style={{ background: fillCss(g) }} />
                </button>
              )
            })}
          </div>
        </Swatches>
      </div>
    </Squircle>
  )
}
