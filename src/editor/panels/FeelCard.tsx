import type { KeyboardEvent } from 'react'
import { applyFeel } from '../../engine'
import type { Feel } from '../../engine'
import { setFeel } from '../../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { FEEL_INFO, FEEL_ORDER } from '../feelInfo'

export const CURVE_WIDTH = 31
export const CURVE_HEIGHT = 24
const CURVE_PAD = 2

/** The curve of a feel, drawn from the engine's own function: how far along the path (up) against time (right). */
export function feelCurvePath(feel: Feel, steps = 24): string {
  const innerW = CURVE_WIDTH - CURVE_PAD * 2
  const innerH = CURVE_HEIGHT - CURVE_PAD * 2
  const round = (n: number) => Math.round(n * 100) / 100
  return Array.from({ length: steps + 1 }, (_, k) => {
    const q = k / steps
    const x = CURVE_PAD + q * innerW
    const y = CURVE_PAD + (1 - applyFeel(feel, q)) * innerH
    return `${k === 0 ? 'M' : 'L'}${round(x)} ${round(y)}`
  }).join(' ')
}

function FeelCurve({ feel }: { feel: Feel }) {
  return (
    <svg className="dm-feel__curve" width={CURVE_WIDTH} height={CURVE_HEIGHT} viewBox={`0 0 ${CURVE_WIDTH} ${CURVE_HEIGHT}`} aria-hidden="true" focusable="false">
      <path d={feelCurvePath(feel)} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={CURVE_WIDTH - CURVE_PAD} cy={CURVE_PAD} r="2.2" fill="#F97316" />
    </svg>
  )
}

/** The Feel card: one row of four small tiles. Plain-words descriptions live in the tooltip, not on the tile. */
export function FeelCard({ pathId }: { pathId: string }) {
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
    <section className="dm-panel dm-card dm-card--feel" aria-labelledby="dm-feel-title">
      <h2 id="dm-feel-title" className="dm-panel__title dm-panel__title--bold">
        Feel
      </h2>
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
              onClick={() => choose(feel)}
              onKeyDown={(e) => onKeyDown(e, index)}
            >
              <FeelCurve feel={feel} />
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
