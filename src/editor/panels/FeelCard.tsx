import type { KeyboardEvent } from 'react'
import type { Feel } from '../../engine'
import { setFeel } from '../../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { FEEL_INFO, FEEL_ORDER } from '../feelInfo'
import { figma } from '../figma'

/**
 * The Feel section of the Path panel (Figma 262:4046): a "Feel" label and one row of four tiles. Plain-words descriptions
 * live in the tooltip, not on the tile.
 */
export function FeelSection({ pathId }: { pathId: string }) {
  const store = useEditorStoreApi()
  const current = useEditor((s) => s.document.paths.find((p) => p.id === pathId)?.feel)
  if (current === undefined) return null

  const choose = (feel: Feel) => store.getState().edit(setFeel(pathId, feel))
  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (step === 0) return
    e.preventDefault()
    const next = FEEL_ORDER[(index + step + FEEL_ORDER.length) % FEEL_ORDER.length]
    if (!next) return
    choose(next)
    document.getElementById(`dm-feel-${next}`)?.focus()
  }

  return (
    <section className="dm-section" aria-labelledby="dm-feel-title">
      <h3 id="dm-feel-title" className="dm-section__label">
        Feel
      </h3>
      <div role="radiogroup" aria-labelledby="dm-feel-title" className="dm-feels">
        {FEEL_ORDER.map((feel, index) => {
          const selected = feel === current
          const info = FEEL_INFO[feel]
          return (
            <button
              key={feel}
              id={`dm-feel-${feel}`}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-describedby={`dm-feel-${feel}-hint`}
              tabIndex={selected ? 0 : -1}
              title={info.description}
              className={selected ? 'dm-feel dm-feel--selected' : 'dm-feel'}
              data-tour={index === 0 ? 'feel' : undefined}
              onClick={() => choose(feel)}
              onKeyDown={(e) => onKeyDown(e, index)}
            >
              <img className="dm-feel__curve" src={figma.feel[feel]} alt="" width={30.8} height={24.2} />
              <span className="dm-feel__name">{info.label}</span>
            </button>
          )
        })}
      </div>
      {FEEL_ORDER.map((feel) => (
        <span key={feel} id={`dm-feel-${feel}-hint`} className="dm-visually-hidden">
          {FEEL_INFO[feel].description}
        </span>
      ))}
    </section>
  )
}
