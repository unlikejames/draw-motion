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
}

export function Slider({ label, value, min, max, step = 1, onChange, format = String }: SliderProps) {
  const id = useId()
  return (
    <div className="dm-field">
      <div className="dm-field__row">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="dm-field__value">
          {format(value)}
        </output>
      </div>
      <input
        id={id}
        className="dm-slider__input"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}
