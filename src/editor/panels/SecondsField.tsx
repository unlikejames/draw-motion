import { useId, useState } from 'react'
import { MAX_HOLD_SECONDS, formatSeconds, parseHold } from '../../store/pauseHolds'

/** What "All objects" shows while the objects have different times (Figma 276:2578). */
export const MIXED = '–'

export interface SecondsFieldProps {
  /** null: the objects have different times; the field shows "â" (Figma 276:2577) and typing gives everyone the number. */
  value: number | null
  disabled?: boolean
  label: string
  onChange: (seconds: number) => void
  /** "sec" in the big stepper (Figma 262:6592), "s" in the small one of each object (263:3891). */
  unit?: 'sec' | 's'
  /** The small field of the "Each object" rows. */
  small?: boolean
}

/**
 * The seconds of a pause stepper: a typeable number with its unit after it. Decimals are fine (0.5), 0 means the object
 * passes, anything above 600 becomes 600. Enter or leaving the field applies it, as one undo step; Escape puts the old
 * number back. Something that is not a number is ignored.
 */
export function SecondsField({ value, disabled = false, label, onChange, unit = 'sec', small = false }: SecondsFieldProps) {
  // What is typed while the field is being edited; null shows the stored value.
  const [draft, setDraft] = useState<string | null>(null)
  const rangeId = useId()
  const mixed = value === null && draft === null
  const shown = draft ?? (value === null ? MIXED : formatSeconds(value))

  const apply = () => {
    if (draft === null) return
    const seconds = parseHold(draft)
    setDraft(null)
    if (seconds !== null && seconds !== value) onChange(seconds)
  }

  const className = ['dm-stepper__value', small ? 'dm-stepper__value--small' : '', value === 0 && draft === null ? 'dm-stepper__value--zero' : ''].filter(Boolean).join(' ')
  return (
    <label className={className}>
      <input
        className="dm-stepper__number"
        type="text"
        inputMode="decimal"
        aria-label={label}
        aria-describedby={rangeId}
        disabled={disabled}
        value={shown}
        style={{ width: `${Math.max(1, shown.length)}ch` }}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setDraft(e.currentTarget.value)}
        onBlur={apply}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            apply()
          } else if (e.key === 'Escape' && draft !== null) {
            // Escape first puts the old number back; a second Escape closes the popover
            e.preventDefault()
            e.stopPropagation()
            setDraft(null)
          }
        }}
      />
      {mixed ? null : <span className="dm-stepper__unit">{unit}</span>}
      <span id={rangeId} className="dm-visually-hidden">
        0 to {MAX_HOLD_SECONDS} seconds; 0 lets it pass
      </span>
    </label>
  )
}
