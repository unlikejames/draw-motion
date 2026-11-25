import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { useEditor } from '../../store/StoreContext'
import { hexToHsv, hsvToHex, parseHex } from '../colour'
import type { Hsv } from '../colour'
import { UI_SCALE } from '../uiScale'

/** The square and the hue bar (Figma 256:5708, 256:5710): 224 wide, 150 and 12 high. */
export const SQUARE = { width: 224, height: 150 }
/** Arrow keys move 1% (hue: 1 degree); with Shift 10. */
const step = (e: { shiftKey: boolean }) => (e.shiftKey ? 10 : 1)

/** Where in an element (0-1 across and down) the pointer is. */
function fraction(e: ReactPointerEvent, el: HTMLElement): { x: number; y: number } {
  const r = el.getBoundingClientRect()
  const x = r.width > 0 ? (e.clientX - r.left) / r.width : 0
  const y = r.height > 0 ? (e.clientY - r.top) / r.height : 0
  return { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) }
}

/**
 * The Custom colour picker (Figma "Color picker" 256:5707, shown beside the card 256:5780): the saturation and brightness
 * square, the hue bar, the preview and the hex field, then up to 5 recent colours. Every change shows at once (`onChange`);
 * the owner makes the whole pick one undo step when it closes. Escape or a press outside closes it.
 */
export function ColourPicker({ value, onChange, onClose, anchor }: { value: string; onChange: (hex: string) => void; onClose: () => void; anchor: HTMLElement | null }) {
  const recent = useEditor((s) => s.recentColours)
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value))
  const [typed, setTyped] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const hex = hsvToHex(hsv)

  const set = (next: Hsv) => {
    setHsv(next)
    setTyped(null)
    onChange(hsvToHex(next))
  }

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null
      if (t && (ref.current?.contains(t) || anchor?.contains(t))) return
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('pointerdown', onDown, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('pointerdown', onDown, true)
    }
  }, [onClose, anchor])

  const drag = (e: ReactPointerEvent<HTMLDivElement>, at: (f: { x: number; y: number }) => Hsv) => {
    const el = e.currentTarget
    el.setPointerCapture?.(e.pointerId)
    set(at(fraction(e, el)))
  }
  const squareAt = (f: { x: number; y: number }) => ({ ...hsv, s: f.x, v: 1 - f.y })
  const hueAt = (f: { x: number }) => ({ ...hsv, h: f.x * 360 })

  const onSquareKey = (e: KeyboardEvent) => {
    const d = step(e) / 100
    const moves: Record<string, Hsv> = {
      ArrowLeft: { ...hsv, s: Math.max(0, hsv.s - d) },
      ArrowRight: { ...hsv, s: Math.min(1, hsv.s + d) },
      ArrowUp: { ...hsv, v: Math.min(1, hsv.v + d) },
      ArrowDown: { ...hsv, v: Math.max(0, hsv.v - d) },
    }
    const next = moves[e.key]
    if (!next) return
    e.preventDefault()
    set(next)
  }
  const onHueKey = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step(e) : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step(e) : 0
    if (!d) return
    e.preventDefault()
    set({ ...hsv, h: Math.min(360, Math.max(0, hsv.h + d)) })
  }
  const commitTyped = (raw: string) => {
    const good = parseHex(raw)
    setTyped(null)
    if (good) set(hexToHsv(good)) // anything else is ignored: the last good colour stays
  }

  // Beside the card, on its left, 8 px apart (Figma 256:5780); the top a little above the swatch row, kept on screen.
  const card = anchor?.closest('.dm-objcard, .dm-panel') ?? null
  const cardRect = card?.getBoundingClientRect()
  const swatch = anchor?.getBoundingClientRect()
  const place = cardRect && swatch ? { left: (cardRect.left - 8 * UI_SCALE) / UI_SCALE - 250, top: Math.max(10, (swatch.top - 30 * UI_SCALE) / UI_SCALE) } : undefined
  const root = (typeof document !== 'undefined' && document.querySelector('.dm-editor')) || null

  const picker = (
    <div className={root ? 'dm-picker dm-picker--floating' : 'dm-picker'} style={root ? place : undefined} ref={ref} role="dialog" aria-label="Custom colour">
      <div
        className="dm-picker__square"
        role="slider"
        tabIndex={0}
        aria-label="Saturation and brightness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(hsv.s * 100)}
        aria-valuetext={`Saturation ${Math.round(hsv.s * 100)} percent, brightness ${Math.round(hsv.v * 100)} percent`}
        style={{ backgroundColor: hsvToHex({ h: hsv.h, s: 1, v: 1 }) }}
        onPointerDown={(e) => drag(e, squareAt)}
        onPointerMove={(e) => e.buttons === 1 && set(squareAt(fraction(e, e.currentTarget)))}
        onKeyDown={onSquareKey}
      >
        <span className="dm-picker__knob" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, backgroundColor: hex }} />
      </div>
      <div
        className="dm-picker__hue"
        role="slider"
        tabIndex={0}
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        onPointerDown={(e) => drag(e, hueAt)}
        onPointerMove={(e) => e.buttons === 1 && set(hueAt(fraction(e, e.currentTarget)))}
        onKeyDown={onHueKey}
      >
        <span className="dm-picker__knob dm-picker__knob--hue" style={{ left: `${(hsv.h / 360) * 100}%`, backgroundColor: hsvToHex({ h: hsv.h, s: 1, v: 1 }) }} />
      </div>
      <div className="dm-picker__hexrow">
        <span className="dm-picker__preview" style={{ backgroundColor: hex }} aria-hidden="true" />
        <input
          className="dm-picker__hex"
          aria-label="Hex colour"
          value={typed ?? hex}
          maxLength={7}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={(e) => commitTyped(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitTyped(e.currentTarget.value)
            }
          }}
        />
      </div>
      {recent.length > 0 ? (
        <>
          <p className="dm-picker__label">Recent</p>
          <div className="dm-picker__recent">
            {recent.map((c) => (
              <button key={c} type="button" className="dm-picker__chip" aria-label={`Recent colour ${c}`} style={{ backgroundColor: c }} onClick={() => set(hexToHsv(c))} />
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
  return root ? createPortal(picker, root) : picker
}
