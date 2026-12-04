import type { KeyboardEvent } from 'react'
import { setDirection, setLoop, setReverse, setShowLine, setSmoothness, setSpacing } from '../../store/documentEdits'
import { sliderToSmoothness, smoothnessToSlider } from '../../store/smoothMap'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { Slider } from '../../ui'
import { figma } from '../figma'

/** A labelled switch (Figma "Switch", 39 x 24). `hint` is a second, smaller line under the label. */
export function Switch({ id, label, hint, on, onChange }: { id: string; label: string; hint?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="dm-switch-row">
      <span className="dm-switch-row__text">
        <span id={`${id}-label`} className="dm-switch-row__label">
          {label}
        </span>
        {hint ? (
          <span id={`${id}-hint`} className="dm-switch-row__hint">
            {hint}
          </span>
        ) : null}
      </span>
      <button
        type="button"
        id={id}
        role="switch"
        aria-checked={on}
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="dm-switch"
        onClick={() => onChange(!on)}
      >
        <img src={on ? figma.motion.switchOn : figma.motion.switchOff} alt="" width={39} height={24} />
      </button>
    </div>
  )
}

const DIRECTIONS = [
  { id: 'forward', label: 'Forward' },
  { id: 'backward', label: 'Backward' },
] as const

/**
 * The "More options" part of the Path panel (Figma 262:4153): Spacing, Smoothness, Direction, Loop and Back and forth, and
 * "Show line while editing". Each change is one undo step (a slider drag is one step too).
 */
export function MoreOptions({ pathId }: { pathId: string }) {
  const store = useEditorStoreApi()
  const path = useEditor((s) => s.document.paths.find((p) => p.id === pathId))
  const linesHidden = useEditor((s) => s.linesHidden)
  const linesKept = useEditor((s) => s.linesKept)
  if (!path) return null
  const { motion } = path
  const direction = motion.direction ?? 'forward'

  const edit = store.getState().edit
  const begin = () => store.getState().beginGesture()
  const end = () => store.getState().endGesture()
  const onDirectionKey = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const next = direction === 'forward' ? 'backward' : 'forward'
    edit(setDirection(pathId, next))
    document.getElementById(`dm-direction-${next}`)?.focus()
  }

  return (
    <div className="dm-more__content" id="dm-more-options">
      <Slider
        label="Spacing"
        value={motion.spacing}
        min={0}
        max={100}
        hideValue
        format={(v) => `${Math.round(v)} percent`}
        onChange={(v) => edit(setSpacing(pathId, v))}
        onGestureStart={begin}
        onGestureEnd={end}
      />
      <Slider
        label="Smoothness"
        value={smoothnessToSlider(motion.smoothness)}
        min={0}
        max={100}
        hideValue
        format={(v) => `${Math.round(v)} percent`}
        onChange={(v) => edit(setSmoothness(pathId, sliderToSmoothness(v)))}
        onGestureStart={begin}
        onGestureEnd={end}
      />
      <div className="dm-direction">
        <span id="dm-direction-label" className="dm-section__label">
          Direction
        </span>
        <div className="dm-segmented" role="radiogroup" aria-labelledby="dm-direction-label">
          {DIRECTIONS.map((d) => (
            <button
              key={d.id}
              id={`dm-direction-${d.id}`}
              type="button"
              role="radio"
              aria-checked={direction === d.id}
              tabIndex={direction === d.id ? 0 : -1}
              className={direction === d.id ? 'dm-segmented__option dm-segmented__option--on' : 'dm-segmented__option'}
              onClick={() => edit(setDirection(pathId, d.id))}
              onKeyDown={onDirectionKey}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>
      <div className="dm-motion__controls">
        <Switch id="dm-loop" label="Loop" on={motion.loop} onChange={(on) => edit(setLoop(pathId, on))} />
        <span className="dm-motion__divider" aria-hidden="true" />
        <Switch id="dm-reverse" label="Back and forth" on={motion.reverse} onChange={(on) => edit(setReverse(pathId, on))} />
      </div>
      {/* with "Lines" off this switch shows just this path's line (James, 2026-12-04); with it on, it hides or shows the line as before */}
      <Switch
        id="dm-show-line"
        label="Show line while editing"
        on={linesHidden ? linesKept.has(pathId) && path.showLine !== false : path.showLine !== false}
        onChange={(on) => {
          if (linesHidden) {
            if (on && path.showLine === false) edit(setShowLine(pathId, true))
            store.getState().keepLine(pathId, on)
          } else edit(setShowLine(pathId, on))
        }}
      />
    </div>
  )
}
