import type { KeyboardEvent } from 'react'
import { stepValue } from '../../store/lookEdits'

/** A row of the manual controls: the label left, the control right, 32 high (docs/design/manual-controls.md). */
export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="dm-mrow">
      <span className="dm-mrow__label">{label}</span>
      {children}
    </div>
  )
}

/** A segmented control that is a radio group: the track #404040, the chosen segment indigo. */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onPick,
  fixed = false,
}: {
  label: string
  /** 196 wide (in a row beside its label) instead of the full width. */
  fixed?: boolean
  value: T
  options: readonly { value: T; label: string }[]
  onPick: (value: T) => void
}) {
  const move = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (d === 0) return
    e.preventDefault()
    const next = options[(i + d + options.length) % options.length]
    if (next) onPick(next.value)
  }
  return (
    <div className={fixed ? "dm-mseg dm-mseg--fixed" : "dm-mseg"} role="radiogroup" aria-label={label}>
      {options.map((o, i) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          className={o.value === value ? 'dm-mseg__tab dm-mseg__tab--on' : 'dm-mseg__tab'}
          onClick={() => onPick(o.value)}
          onKeyDown={(e) => move(e, i)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** A stepper, "−  value  +": the buttons and the arrow keys change it by `step`; it stays between `min` and `max`. */
export function Stepper({
  label,
  value,
  step,
  min,
  max,
  format,
  onChange,
  wide = false,
}: {
  label: string
  /** 112 wide (a single stepper in a row) instead of 104 (one of a pair). */
  wide?: boolean
  value: number
  step: number
  min: number
  max: number
  format: (v: number) => string
  onChange: (v: number) => void
}) {
  const go = (d: 1 | -1) => {
    const next = stepValue(value, d, step, min, max)
    if (next !== value) onChange(next)
  }
  return (
    <div className={wide ? "dm-mstep dm-mstep--wide" : "dm-mstep"} role="group" aria-label={label}>
      <button type="button" className="dm-mstep__btn" aria-label={`Less ${label}`} disabled={value <= min} onClick={() => go(-1)}>
        −
      </button>
      <span
        className="dm-mstep__value"
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuetext={format(value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
            e.preventDefault()
            go(1)
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
            e.preventDefault()
            go(-1)
          }
        }}
      >
        {format(value)}
      </span>
      <button type="button" className="dm-mstep__btn" aria-label={`More ${label}`} disabled={value >= max} onClick={() => go(1)}>
        +
      </button>
    </div>
  )
}

/** A section: its head (Medium 14, grey), then its controls, 10 apart. */
export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="dm-msection">
      <span className="dm-msection__head">{title}</span>
      {children}
    </div>
  )
}
