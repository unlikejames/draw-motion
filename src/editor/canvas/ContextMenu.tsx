import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'

/** One row of a right-click menu. A row with `submenu` opens one more level (never deeper). */
export interface MenuItem {
  label: string
  onSelect?: () => void
  submenu?: MenuItem[]
  /** Delete: red, after a divider. */
  danger?: boolean
  /** A line above it (sets a different kind of choice apart, e.g. "Draw a new path" under the paths). */
  separated?: boolean
  /** A picture that stands for it: a submenu whose rows all have one is shown as a grid of pictures (the name on hover). */
  icon?: string
}

/** The menu's width (Figma 510:9269). */
export const MENU_WIDTH = 220

/**
 * A right-click menu (Figma 510:9269, Apple guidelines): only what fits the item, no shortcuts, Delete last in red after a
 * divider, one submenu level. Arrow keys move, Enter or → opens, ← or Esc goes back; a click outside closes it.
 */
export function ContextMenu({ at, items, onClose }: { at: { x: number; y: number }; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState<number | null>(null)
  const [subActive, setSubActive] = useState(0)

  useEffect(() => {
    ref.current?.focus()
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    window.addEventListener('pointerdown', away, true)
    window.addEventListener('blur', onClose)
    return () => {
      window.removeEventListener('pointerdown', away, true)
      window.removeEventListener('blur', onClose)
    }
  }, [onClose])

  const choose = (item: MenuItem | undefined, index: number) => {
    if (!item) return
    if (item.submenu) {
      setOpen(index)
      setSubActive(0)
      return
    }
    onClose()
    item.onSelect?.()
  }

  const onKey = (e: ReactKeyboardEvent) => {
    e.stopPropagation()
    const sub = open !== null ? items[open]?.submenu : undefined
    if (e.key === 'Escape' || (e.key === 'ArrowLeft' && sub)) {
      e.preventDefault()
      if (sub) setOpen(null)
      else onClose()
      return
    }
    const list = sub ?? items
    const at = sub ? subActive : active
    const set = sub ? setSubActive : setActive
    if (e.key === 'ArrowDown') set((at + 1) % list.length)
    else if (e.key === 'ArrowUp') set((at - 1 + list.length) % list.length)
    else if (e.key === 'Enter' || e.key === ' ' || (e.key === 'ArrowRight' && !sub)) choose(list[at], at)
    else return
    e.preventDefault()
  }

  const rows = (list: MenuItem[], current: number, onHover: (i: number) => void, onPick: (item: MenuItem, i: number) => void, openIndex: number | null) =>
    list.map((item, i) => (
      <div key={item.label} role="none">
        {(item.danger || item.separated) && i > 0 ? <div className="dm-menu__divider" role="separator" /> : null}
        <div
          role="menuitem"
          aria-haspopup={item.submenu ? 'menu' : undefined}
          aria-expanded={item.submenu ? openIndex === i : undefined}
          className={`dm-menu__item${current === i ? ' dm-menu__item--active' : ''}${item.danger ? ' dm-menu__item--danger' : ''}`}
          onPointerEnter={() => onHover(i)}
          onClick={() => onPick(item, i)}
        >
          {item.label}
          {item.submenu ? <span className="dm-menu__chevron" aria-hidden="true">›</span> : null}
        </div>
      </div>
    ))

  const sub = open !== null ? items[open]?.submenu : undefined
  const grid = sub !== undefined && sub.every((item) => item.icon)
  return (
    <div
      ref={ref}
      className="dm-menu"
      role="menu"
      tabIndex={-1}
      style={{ left: at.x, top: at.y, width: MENU_WIDTH }}
      onKeyDown={onKey}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {rows(
        items,
        active,
        (i) => {
          setActive(i)
          setOpen(items[i]?.submenu ? i : null)
        },
        choose,
        open,
      )}
      {sub && grid ? (
        <div className="dm-menu dm-menu--sub dm-menu--grid" role="menu" style={{ left: MENU_WIDTH + 4, top: (open ?? 0) * 32 }}>
          {sub.map((item, i) => (
            <div
              key={item.label}
              role="menuitem"
              aria-label={item.label}
              title={item.label}
              className={`dm-menu__tile${subActive === i ? ' dm-menu__item--active' : ''}`}
              onPointerEnter={() => setSubActive(i)}
              onClick={() => choose(item, i)}
            >
              <img src={item.icon} alt="" width={20} height={20} />
            </div>
          ))}
        </div>
      ) : sub ? (
        <div className="dm-menu dm-menu--sub" role="menu" style={{ left: MENU_WIDTH + 4, top: (open ?? 0) * 32, width: 160 }}>
          {rows(sub, subActive, setSubActive, (item, i) => choose(item, i), null)}
        </div>
      ) : null}
    </div>
  )
}
