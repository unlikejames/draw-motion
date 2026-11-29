import { useCallback, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useEditorStoreApi } from '../../store/StoreContext'
import customColour from '../assets/figma/card-custom-colour.svg'
import { parseHex } from '../colour'
import { ColourPicker } from './ColourPicker'

/** The colour swatches of the Shape and Text cards (Figma 269:2832), in order. Custom colour comes last (R7b). */
export const SWATCHES: readonly { name: string; value: string }[] = [
  { name: 'White', value: '#FFFFFF' },
  { name: 'Black', value: '#000000' },
  { name: 'Blue', value: '#6366F1' },
  { name: 'Golden Yellow', value: '#F59E0B' },
  { name: 'Pink', value: '#D946EF' },
  { name: 'Green', value: '#22C55E' },
]

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** True when the colour is not one of the preset swatches: the Custom swatch shows it is chosen (R7b.5). */
export function isCustom(value: string): boolean {
  return !SWATCHES.some((s) => same(s.value, value))
}

/**
 * The swatch row (269:2833): 36 x 36, 8 px corners, the chosen one ringed in white; one undo step per pick. The last swatch
 * opens the Custom colour picker: its changes show at once and the whole pick is one undo step when it closes (R7b.3).
 */
export function Swatches({
  value,
  onPick,
  label = 'Color',
  children,
}: {
  /** The colour in use; null when it is not a plain colour (a gradient background): no swatch shows the ring. */
  value: string | null
  onPick: (colour: string) => void
  label?: string
  /** More swatch rows under this one (the Scene card's gradients). */
  children?: ReactNode
}) {
  const store = useEditorStoreApi()
  const [open, setOpen] = useState(false)
  const custom = useRef<HTMLButtonElement>(null)
  const latest = useRef(value)
  latest.current = value
  const start = useRef(value)

  const customOn = value !== null && isCustom(value)
  const openPicker = () => {
    start.current = value
    store.getState().beginGesture()
    setOpen(true)
  }
  const close = useCallback(() => {
    setOpen(false)
    store.getState().endGesture()
    const hex = latest.current === null ? null : parseHex(latest.current)
    if (hex && (start.current === null || !same(hex, start.current))) store.getState().addRecentColour(hex)
  }, [store])

  return (
    <div className="dm-objcard__group">
      <span id="dm-swatch-label" className="dm-objcard__label">
        {label}
      </span>
      <div className="dm-swatches" role="radiogroup" aria-labelledby="dm-swatch-label">
        {SWATCHES.map((s) => {
          const on = value !== null && same(s.value, value)
          return (
            <button
              key={s.name}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={s.name}
              className={on ? 'dm-swatch dm-swatch--on' : 'dm-swatch'}
              data-colour={s.name}
              onClick={() => onPick(s.value)}
            >
              <span className="dm-swatch__fill" style={{ background: s.value }} />
            </button>
          )
        })}
        <button
          ref={custom}
          type="button"
          role="radio"
          aria-checked={customOn}
          aria-label="Custom colour"
          aria-haspopup="dialog"
          aria-expanded={open}
          className={customOn ? 'dm-swatch dm-swatch--custom dm-swatch--on' : 'dm-swatch dm-swatch--custom'}
          onClick={() => (open ? close() : openPicker())}
        >
          <img src={customColour} alt="" width={36} height={36} />
        </button>
      </div>
      {children}
      {open ? <ColourPicker value={value ?? '#FFFFFF'} onChange={onPick} onClose={close} anchor={custom.current} title="Custom colour" /> : null}
    </div>
  )
}
