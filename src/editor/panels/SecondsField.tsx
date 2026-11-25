import { useState } from 'react'
import { MAX_HOLD_SECONDS, formatSeconds, parseHold } from '../../store/pauseHolds'

/**
 * The seconds in the Pause point stepper (Figma 137:2589): a typeable number with "sec" after it. Decimals are fine (0.5),
 * 0 means the object passes, anything above 600 becomes 600. Enter or leaving the field applies it, as one undo step;
 * Escape puts the old number back. Something that is not a number is ignored.
 */
export function SecondsField({ value, disabled, label, onChange }: { value: number; disabled: boolean; label: string; onChange: (seconds: number) => void }) {
  // What is typed while the field is being edited; null shows the stored value.
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? formatSeconds(value)

  const apply = () => {
    if (draft === null) return
    const seconds = parseHold(draft)
    setDraft(null)
    if (seconds !== null && seconds !== value) onChange(seconds)
  }

  return (
    <label className="dm-stepper__value">
      <input
        className="dm-stepper__number"
        type="text"
        inputMode="decimal"
        aria-label={label}
        aria-describedby="dm-stepper-range"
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
          } else if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            setDraft(null)
          }
        }}
      />
      <span className="dm-stepper__unit">sec</span>
      <span id="dm-stepper-range" className="dm-visually-hidden">
        0 to {MAX_HOLD_SECONDS} seconds; 0 lets it pass
      </span>
    </label>
  )
}
