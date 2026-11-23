import { useId } from 'react'
import type { CSSProperties } from 'react'

export interface SliderProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
  /** Turns the value into text for the right-hand side, for example "40%". */
  format?: (value: number) => string
  /** Hides the number on screen (the panels in the editor show none). Screen readers still hear it. */
  hideValue?: boolean
  /** A drag (or a run of key presses) starts and ends. The editor turns one drag into one undo step. */
  onGestureStart?: () => void
  onGestureEnd?: () => void
}

export function Slider({ label, value, min, max, step = 1, onChange, format = String, hideValue = false, onGestureStart, onGestureEnd }: SliderProps) {
  const id = useId()
  const fraction = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0
  return (
    <div className="dm-field">
      <div className="dm-field__row">
        <label htmlFor={id}>{label}</label>
        {hideValue ? null : (
          <output htmlFor={id} className="dm-field__value">
            {format(value)}
          </output>
        )}
      </div>
      <input
        id={id}
        className="dm-slider__input"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        style={{ '--dm-fill': `${fraction * 100}%`, '--dm-p': String(fraction) } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerDown={onGestureStart}
        onPointerUp={onGestureEnd}
        onPointerCancel={onGestureEnd}
        onKeyDown={onGestureStart}
        onKeyUp={onGestureEnd}
        onBlur={onGestureEnd}
      />
    </div>
  )
}
