import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { helpText, keepRatio, parseSide, previewBox } from './customSize'
import type { Size } from './customSize'

/**
 * The Custom size window (Figma 321:6020, modal 321:6263): Width and Height in px, the keep-the-ratio button, the rule and the
 * real result, a live preview of the shape (no caption, James 27 Nov), Cancel and "Use this size" (off until both sides are
 * valid). Enter uses the size, Escape or the x closes, Tab stays inside. The page behind is dimmed black at 70% (321:6262).
 */
export function CustomSizeWindow({ initial, onUse, onClose }: { initial: Size; onUse: (size: Size) => void; onClose: () => void }) {
  const [width, setWidth] = useState(String(initial.width))
  const [height, setHeight] = useState(String(initial.height))
  const [locked, setLocked] = useState(false)
  const ratio = useRef(initial.width / initial.height)
  const box = useRef<HTMLDivElement>(null)

  const w = parseSide(width)
  const h = parseSide(height)
  const size = w && h ? { width: w, height: h } : null
  const shown = size ? previewBox(size) : null

  useEffect(() => {
    box.current?.querySelector<HTMLInputElement>('input')?.select()
  }, [])

  const change = (side: 'width' | 'height', raw: string) => {
    if (side === 'width') setWidth(raw)
    else setHeight(raw)
    const n = parseSide(raw)
    if (!locked || n === null) return
    const other = String(keepRatio(side, n, ratio.current))
    if (side === 'width') setHeight(other)
    else setWidth(other)
  }

  const toggleLock = () => {
    if (!locked && size) ratio.current = size.width / size.height
    setLocked((l) => !l)
  }

  const use = () => {
    if (size) onUse(size)
  }

  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
      e.preventDefault()
      use()
      return
    }
    if (e.key !== 'Tab' || !box.current) return
    const items = [...box.current.querySelectorAll<HTMLElement>('input, button:not(:disabled)')]
    const first = items[0]
    const last = items[items.length - 1]
    if (!first || !last) return
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <div className="dm-dim" onKeyDown={onKey} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dm-customwin dm-window" ref={box} role="dialog" aria-modal="true" aria-labelledby="dm-customwin-title" aria-describedby="dm-customwin-help">
        <header className="dm-customwin__head">
          <h2 id="dm-customwin-title" className="dm-customwin__title">
            Custom size
          </h2>
          <button type="button" className="dm-customwin__close" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </header>
        <div className="dm-customwin__fields">
          <Side label="Width" value={width} invalid={w === null} onChange={(v) => change('width', v)} />
          <Side label="Height" value={height} invalid={h === null} onChange={(v) => change('height', v)} />
          <button
            type="button"
            className={locked ? 'dm-customwin__lock dm-customwin__lock--on' : 'dm-customwin__lock'}
            aria-pressed={locked}
            aria-label="Keep the ratio"
            title="Keep the ratio"
            onClick={toggleLock}
          >
            <span aria-hidden="true">🔗</span>
          </button>
        </div>
        <p id="dm-customwin-help" className="dm-customwin__help" aria-live="polite">
          {helpText(size)}
        </p>
        <div className="dm-customwin__preview" aria-hidden="true">
          {/* no caption under it (James, 27 Nov): the sizes are typed in above, and the box takes their shape */}
          {shown ? <span className="dm-customwin__shape" style={shown} /> : <span className="dm-customwin__empty" />}
        </div>
        <div className="dm-customwin__actions">
          <button type="button" className="dm-customwin__cancel" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="dm-customwin__use" disabled={size === null} onClick={use}>
            Use this size
          </button>
        </div>
      </div>
    </div>
  )
}

function Side({ label, value, invalid, onChange }: { label: string; value: string; invalid: boolean; onChange: (v: string) => void }) {
  return (
    <label className="dm-customwin__side">
      <span className="dm-customwin__sidelabel">{label}</span>
      <span className={invalid ? 'dm-customwin__box dm-customwin__box--bad' : 'dm-customwin__box'}>
        <input inputMode="numeric" aria-label={`${label} in pixels`} aria-invalid={invalid} value={value} onChange={(e) => onChange(e.target.value)} />
        <span aria-hidden="true">px</span>
      </span>
    </label>
  )
}
