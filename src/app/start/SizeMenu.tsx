import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Squircle } from '../../ui/Squircle'
import type { FormatId } from '../../render/scene'
import checkIcon from './assets/describe/menu-check.svg'
import plusIcon from './assets/describe/menu-plus.svg'
import postIcon from './assets/describe/menu-post.svg'
import reelIcon from './assets/describe/menu-reel.svg'
import wideIcon from './assets/describe/menu-wide.svg'

/** The sizes in the menu, in order, with their shape icons (Figma 449:9270, 449:9276, 449:9281). */
export const SIZE_MENU: readonly { id: FormatId; label: string; icon: string }[] = [
  { id: 'reel', label: 'Reel 9:16', icon: reelIcon },
  { id: 'post', label: 'Post 4:5', icon: postIcon },
  { id: 'wide', label: 'Wide 16:9', icon: wideIcon },
]
export const CUSTOM_LABEL = 'Custom size…'
/** The menu opens this far under the chip (Figma 448:11585). */
export const MENU_GAP = 6
/** …and starts 4.1 left of the chip (Figma 449:9269 at x 581, the chip 448:11813 at 585.1), so the rows' text lines up. */
export const MENU_X = -4.1

/**
 * The size menu under the size chip (Figma "01b Start — size menu (Apple-style)" 448:11585, menu 449:9269): a glass panel
 * floating above everything (a portal, so the banner never clips it), left-aligned 6 px under the chip. A tick marks the
 * current size; each row has its shape on the right; a line, then "Custom size…" with a +. Arrow keys move, Enter picks,
 * Escape closes and gives focus back to the chip.
 */
export function SizeMenu({
  anchor,
  current,
  onPick,
  onCustom,
  onClose,
}: {
  anchor: RefObject<HTMLElement | null>
  /** The picked format, or 'custom'. */
  current: FormatId | 'custom'
  onPick: (id: FormatId) => void
  /** Left out on the result stage: there the next version takes one of the three formats. */
  onCustom?: () => void
  onClose: () => void
}) {
  const menu = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.current?.getBoundingClientRect()
      if (r) setAt({ left: r.left + MENU_X, top: r.bottom + MENU_GAP })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [anchor])

  // the checked row (or the first) takes focus when it opens
  useEffect(() => {
    const first = menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]') ?? menu.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"]')
    first?.focus()
  }, [])

  // a press outside closes it
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!menu.current?.contains(t) && !anchor.current?.contains(t)) onClose()
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [anchor, onClose])

  const close = () => {
    onClose()
    anchor.current?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      items[(i + step + items.length) % items.length]?.focus()
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      items[e.key === 'Home' ? 0 : items.length - 1]?.focus()
    } else if (e.key === 'Tab') {
      close()
    }
  }

  const row = (key: string, label: string, checked: boolean, icon: string, onClick: () => void) => (
    <button key={key} type="button" role="menuitemradio" aria-checked={checked} className="dm-sizemenu__row" onClick={onClick}>
      <span className="dm-sizemenu__check" aria-hidden="true">
        {checked ? <img src={checkIcon} alt="" width={14} height={14} /> : null}
      </span>
      <span className="dm-sizemenu__label">{label}</span>
      <img className="dm-sizemenu__icon" src={icon} alt="" width={16} height={16} />
    </button>
  )

  // a fixed holder places it under the chip; the glass panel inside has the smoothed 20 px outline with its CSS shadow
  // drawn on it
  return createPortal(
    <div className="dm-sizemenu-at" style={at ? { left: at.left, top: at.top } : { visibility: 'hidden' }}>
      <Squircle
        ref={menu}
        className="dm-sizemenu"
        shadows="css"
        role="menu"
        aria-label="Size"
        onKeyDown={onKeyDown}
      >
      {SIZE_MENU.map((o) =>
        row(o.id, o.label, current === o.id, o.icon, () => {
          onPick(o.id)
          anchor.current?.focus()
        }),
      )}
      {onCustom ? (
        <>
          <div className="dm-sizemenu__line" role="separator" />
          {row('custom', CUSTOM_LABEL, current === 'custom', plusIcon, onCustom)}
        </>
      ) : null}
      </Squircle>
    </div>,
    document.body,
  )
}
