import { useId } from 'react'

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
}

export function Slider({ label, value, min, max, step = 1, onChange, format = String, hideValue = false }: SliderProps) {
  const id = useId()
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
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}
