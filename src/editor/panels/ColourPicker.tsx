import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { useEditor } from '../../store/StoreContext'
import { hexToHsv, hsvToHex, joinColour, splitColour } from '../colour'
import type { Hsv } from '../colour'
import { UI_SCALE } from '../uiScale'
import { Squircle } from '../../ui/Squircle'

interface EyeDropperApi {
  open(): Promise<{ sRGBHex: string }>
}
const eyeDropper = (): (new () => EyeDropperApi) | null => (typeof window !== 'undefined' ? ((window as unknown as { EyeDropper?: new () => EyeDropperApi }).EyeDropper ?? null) : null)

/** The square and the hue bar (Figma 256:5708, 256:5710): 224 wide, 150 and 12 high. */
export const SQUARE = { width: 256, height: 168 }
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
export function ColourPicker({ value, onChange, onClose, anchor, title = 'Colour' }: { value: string; onChange: (hex: string) => void; onClose: () => void; anchor: HTMLElement | null; title?: string }) {
  const recent = useEditor((s) => s.recentColours)
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value))
  const [alpha, setAlpha] = useState<number>(() => splitColour(value)?.alpha ?? 1)
  const [typed, setTyped] = useState<string | null>(null)
  const [typedAlpha, setTypedAlpha] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  const set = (next: Hsv, a: number = alpha) => {
    setHsv(next)
    setAlpha(a)
    setTyped(null)
    setTypedAlpha(null)
    onChange(joinColour(hsvToHex(next), a))
  }
  const setOpacity = (a: number) => set(hsv, Math.min(1, Math.max(0, a)))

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
    const good = splitColour(raw)
    setTyped(null)
    if (good) set(hexToHsv(good.hex), raw.replace('#', '').length === 8 ? good.alpha : alpha) // anything else is ignored: the last good colour stays
  }
  const commitAlpha = (raw: string) => {
    setTypedAlpha(null)
    const n = Number(raw.replace('%', '').replace(',', '.').trim())
    if (raw.trim() !== '' && Number.isFinite(n)) setOpacity(n / 100)
  }
  const onAlphaKey = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step(e) : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step(e) : 0
    if (!d) return
    e.preventDefault()
    setOpacity(alpha + d / 100)
  }
  const Eye = eyeDropper()
  const pickFromScreen = () => {
    if (!Eye) return
    new Eye().open().then(
      (r) => {
        const c = splitColour(r.sRGBHex)
        if (c) set(hexToHsv(c.hex))
      },
      () => undefined, // cancelled
    )
  }

  // Beside the card, on its left, 8 px apart (Figma 256:5780); the top a little above the swatch row, kept on screen.
  const card = anchor?.closest('.dm-objcard, .dm-panel') ?? null
  const cardRect = card?.getBoundingClientRect()
  const swatch = anchor?.getBoundingClientRect()
  const place = cardRect && swatch ? { left: (cardRect.left - 8 * UI_SCALE) / UI_SCALE - 280, top: Math.max(10, (swatch.top - 30 * UI_SCALE) / UI_SCALE) } : undefined
  const root = (typeof document !== 'undefined' && document.querySelector('.dm-editor')) || null

  const solid = hsvToHex(hsv)
  const picker = (
    <div className={root ? 'dm-cp-wrap dm-cp-wrap--floating' : 'dm-cp-wrap'} style={root ? place : undefined}>
    <Squircle
      className="dm-cp"
      ref={ref as React.Ref<HTMLElement>}
      role="dialog"
      aria-label={title}
      radius={24}
      stroke={{ width: 1, color: 'rgb(255 255 255 / 8%)' }}
    >
      <div className="dm-cp__head">
        <span className="dm-cp__title">{title}</span>
        <button type="button" className="dm-pill dm-cp__done" style={{ '--h': '28px' } as React.CSSProperties} onClick={onClose}>
          <span className="dm-pill__label">Done</span>
        </button>
      </div>
      <div
        className="dm-cp__square"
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
        <span className="dm-cp__knob" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, backgroundColor: solid }} />
      </div>
      <div
        className="dm-cp__bar dm-cp__hue"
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
        <span className="dm-cp__knob dm-cp__knob--bar" style={{ left: `${(hsv.h / 360) * 100}%`, backgroundColor: hsvToHex({ h: hsv.h, s: 1, v: 1 }) }} />
      </div>
      <div
        className="dm-cp__bar dm-cp__alpha"
        role="slider"
        tabIndex={0}
        aria-label="Opacity"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(alpha * 100)}
        aria-valuetext={`${Math.round(alpha * 100)} percent`}
        style={{ ['--cp-colour' as string]: solid }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId)
          setOpacity(fraction(e, e.currentTarget).x)
        }}
        onPointerMove={(e) => e.buttons === 1 && setOpacity(fraction(e, e.currentTarget).x)}
        onKeyDown={onAlphaKey}
      >
        <span className="dm-cp__knob dm-cp__knob--bar" style={{ left: `${alpha * 100}%`, backgroundColor: solid }} />
      </div>
      <div className="dm-cp__row">
        {Eye ? (
          <button type="button" className="dm-cp__eye" aria-label="Pick a colour from the screen" onClick={pickFromScreen}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m2 22 1-1h3l9-9" />
              <path d="M3 21v-3l9-9" />
              <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />
            </svg>
          </button>
        ) : null}
        <input
          className="dm-cp__hex"
          aria-label="Hex colour"
          value={typed ?? solid}
          maxLength={9}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={(e) => commitTyped(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitTyped(e.currentTarget.value)
            }
          }}
        />
        <input
          className="dm-cp__opacity"
          aria-label="Opacity percent"
          inputMode="numeric"
          value={typedAlpha ?? `${Math.round(alpha * 100)}%`}
          onChange={(e) => setTypedAlpha(e.target.value)}
          onBlur={(e) => commitAlpha(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitAlpha(e.currentTarget.value)
            }
          }}
        />
      </div>
      {recent.length > 0 ? (
        <div className="dm-cp__recentwrap">
          <p className="dm-cp__label">Recent</p>
          <div className="dm-cp__recent">
            {recent.slice(0, 6).map((c) => (
              <button
                key={c}
                type="button"
                className="dm-cp__chip"
                aria-label={`Recent colour ${c}`}
                style={{ backgroundColor: c }}
                onClick={() => {
                  const sp = splitColour(c)
                  if (sp) set(hexToHsv(sp.hex), sp.alpha)
                }}
              />
            ))}
          </div>
        </div>
      ) : null}
    </Squircle>
    </div>
  )
  return root ? createPortal(picker, root) : picker
}
