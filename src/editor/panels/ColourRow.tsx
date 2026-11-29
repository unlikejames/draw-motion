import { useCallback, useRef, useState } from 'react'
import { useEditorStoreApi } from '../../store/StoreContext'
import { parseHex } from '../colour'
import { ColourPicker } from './ColourPicker'
import { Row } from './Controls'

/** The four quick colours of the manual controls. */
export const QUICK_COLOURS: readonly { name: string; value: string }[] = [
  { name: 'White', value: '#FFFFFF' },
  { name: 'Dark', value: '#17121F' },
  { name: 'Yellow', value: '#FACC15' },
  { name: 'Purple', value: '#6B3FD8' },
]

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * A "Colour" row: four swatches (the current one ringed), then the rainbow "+" that opens the colour picker. A pick from a
 * swatch is one undo step; a whole drag in the picker is one step, committed when it closes.
 */
export function ColourRow({ label, value, onPick }: { label: string; value: string; onPick: (colour: string) => void }) {
  const store = useEditorStoreApi()
  const [open, setOpen] = useState(false)
  const plus = useRef<HTMLButtonElement>(null)
  const latest = useRef(value)
  latest.current = value
  const start = useRef(value)
  const openPicker = () => {
    start.current = value
    store.getState().beginGesture()
    setOpen(true)
  }
  const close = useCallback(() => {
    setOpen(false)
    store.getState().endGesture()
    const hex = parseHex(latest.current)
    if (hex && !same(hex, start.current)) store.getState().addRecentColour(hex)
  }, [store])
  return (
    <div className="dm-objcard__group dm-colourrow">
      <Row label="Colour">
        <div className="dm-mswatches" role="radiogroup" aria-label={label}>
          {QUICK_COLOURS.map((c) => {
            const on = same(c.value, value)
            return (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={c.name}
                className={on ? 'dm-mswatch dm-mswatch--on' : 'dm-mswatch'}
                style={{ background: c.value }}
                onClick={() => onPick(c.value)}
              />
            )
          })}
          <button
            ref={plus}
            type="button"
            className="dm-mrainbow"
            aria-label={`More colours for ${label.toLowerCase()}`}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => (open ? close() : openPicker())}
          >
            <span className="dm-mrainbow__core" aria-hidden="true">
              +
            </span>
          </button>
        </div>
      </Row>
      {open ? <ColourPicker value={value} onChange={onPick} onClose={close} anchor={plus.current} title={label} /> : null}
    </div>
  )
}

/** One round swatch that opens the colour picker (the Scene card's background colours). The whole drag is one undo step. */
export function PickSwatch({ label, value, onChange }: { label: string; value: string; onChange: (colour: string) => void }) {
  const store = useEditorStoreApi()
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => {
    setOpen(false)
    store.getState().endGesture()
  }, [store])
  return (
    <span className="dm-pickswatch">
      <button
        ref={button}
        type="button"
        className="dm-mswatch"
        style={{ background: value }}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (open) return close()
          store.getState().beginGesture()
          setOpen(true)
        }}
      />
      {open ? <ColourPicker value={value} onChange={onChange} onClose={close} anchor={button.current} title={label} /> : null}
    </span>
  )
}
