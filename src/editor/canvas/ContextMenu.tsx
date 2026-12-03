import type { Point } from '../../engine'
import { PathPreviewIcon } from '../PathPreviewIcon'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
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
  /** A path's own drawing beside its name, as in the Paths list (James, 3 Dec). */
  pathPoints?: readonly Point[]
  /** "Draw a new path" among drawn paths: a + in the same box, so the names line up. */
  newPath?: boolean
}

/** The menu's width (Figma 510:9269). */
export const MENU_WIDTH = 220

/**
 * A right-click menu (Figma 510:9269, Apple guidelines): only what fits the item, no shortcuts, Delete last in red after a
 * divider, one submenu level. Arrow keys move, Enter or → opens, ← or Esc goes back; a click outside closes it.
 */
export function ContextMenu({ at, items, onClose }: { at: { x: number; y: number }; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLSpanElement>(null)
  const place = useFloating(anchor, ref)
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
          className={`dm-menu__item${current === i ? ' dm-menu__item--active' : ''}${item.danger ? ' dm-menu__item--danger' : ''}${item.pathPoints || item.newPath ? ' dm-menu__item--path' : ''}`}
          onPointerEnter={() => onHover(i)}
          onClick={() => onPick(item, i)}
        >
          {item.pathPoints ? (
            <span className="dm-menu__pathrow">
              <PathPreviewIcon points={item.pathPoints} faded={false} selected={current === i} />
              {item.label}
            </span>
          ) : item.newPath ? (
            <span className="dm-menu__pathrow">
              <span className="dm-menu__newpath" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 14 14">
                  <path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </span>
              {item.label}
            </span>
          ) : (
            item.label
          )}
          {item.submenu ? <span className="dm-menu__chevron" aria-hidden="true">›</span> : null}
        </div>
      </div>
    ))

  const sub = open !== null ? items[open]?.submenu : undefined
  const grid = sub !== undefined && sub.every((item) => item.icon)
  // a submenu opens to the right, or to the left when the window has no room for it there
  const subSide = place.subLeft ? { right: MENU_WIDTH + 4 } : { left: MENU_WIDTH + 4 }
  const menu = (
    <div
      ref={ref}
      className={place.ready ? 'dm-menu dm-menu--floating dm-menu--shown' : 'dm-menu dm-menu--floating'}
      data-above={place.above ? 'true' : undefined}
      role="menu"
      tabIndex={-1}
      style={{ left: place.x, top: place.y, width: MENU_WIDTH, zoom: place.zoom, maxHeight: place.maxHeight, visibility: place.ready ? undefined : 'hidden' }}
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
        <div className="dm-menu dm-menu--sub dm-menu--grid" role="menu" style={{ ...subSide, top: (open ?? 0) * 32 }}>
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
        <div className="dm-menu dm-menu--sub" role="menu" style={{ ...subSide, top: (open ?? 0) * 32, width: 160 }}>
          {rows(sub, subActive, setSubActive, (item, i) => choose(item, i), null)}
        </div>
      ) : null}
    </div>
  )
  // The menu floats above everything (James, 3 Dec: never cut off by a panel, never a sideways scroll), as Figma, Canva and
  // Subframe do: drawn at the top of the page, where its spot in the parent says, at the parent's size, kept inside the window.
  return (
    <>
      <span ref={anchor} className="dm-menu__anchor" style={{ left: at.x, top: at.y }} aria-hidden="true" />
      {typeof document === 'undefined' ? menu : createPortal(menu, document.body)}
    </>
  )
}

const EDGE = 8

/**
 * Where a floating menu goes: the screen point of its anchor, at the size its parent is drawn (the panels are zoomed); moved
 * in to stay EDGE inside the window, or above its anchor when there is no room below; never taller than the window.
 */
function useFloating(anchor: React.RefObject<HTMLSpanElement | null>, menu: React.RefObject<HTMLDivElement | null>) {
  const [place, setPlace] = useState({ x: 0, y: 0, zoom: 1, maxHeight: undefined as number | undefined, subLeft: false, ready: false, above: false })
  useLayoutEffect(() => {
    const a = anchor.current
    const m = menu.current
    if (!a || !m) return
    const box = a.getBoundingClientRect()
    const parent = a.parentElement
    const pr = parent?.getBoundingClientRect()
    const zoom = parent && pr && parent.offsetWidth > 0 && pr.width > 0 ? pr.width / parent.offsetWidth : 1
    const w = MENU_WIDTH * zoom
    const h = m.offsetHeight * zoom
    const vw = window.innerWidth || 0
    const vh = window.innerHeight || 0
    let x = box.left
    let y = box.top
    if (vw > 0 && x + w > vw - EDGE) x = Math.max(EDGE, vw - EDGE - w)
    let maxHeight: number | undefined
    if (vh > 0 && y + h > vh - EDGE) {
      const above = box.top - h
      if (above >= EDGE) y = above
      else {
        y = Math.max(EDGE, vh - EDGE - h)
        if (h > vh - 2 * EDGE) {
          y = EDGE
          maxHeight = (vh - 2 * EDGE) / zoom
        }
      }
    }
    const subLeft = vw > 0 && x + w + (4 + 220) * zoom > vw - EDGE
    // the left and top of a zoomed element are counted in its own (zoomed) pixels
    setPlace({ x: x / zoom, y: y / zoom, zoom, maxHeight, subLeft, ready: true, above: y < box.top })
  }, [anchor, menu])
  return place
}
