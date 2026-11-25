import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { UI_SCALE } from '../uiScale'
import checkIcon from '../assets/figma/font-check.svg'
import searchIcon from '../assets/figma/font-search.svg'
import { useFontLibrary, useFontVersion } from '../fonts/FontContext'
import { POPULAR_FONTS, findWeights, loadFamilyList, previewFamily, searchFamilies } from '../fonts/fonts'
import { useRowPreviews } from './useRowPreviews'
import type { FontFamily } from '../fonts/fonts'

/** The weights of a family once known (null while the list loads). Inter, the default, is known at once. */
export function useFamilyWeights(family: string): readonly number[] | null {
  const popular = POPULAR_FONTS.find(([n]) => n === family)?.[1] ?? null
  const [found, setFound] = useState<{ family: string; weights: readonly number[] | null } | null>(null)
  useEffect(() => {
    if (popular) return
    let alive = true
    void findWeights(family).then((weights) => alive && setFound({ family, weights }))
    return () => {
      alive = false
    }
  }, [family, popular])
  return popular ?? (found?.family === family ? found.weights : null)
}

/** The CSS font stack for a menu row: its own typeface, Inter until it has loaded (R5.7). */
const stack = (family: string) => `"${family.replace(/["\\]/g, '')}", Inter, sans-serif`

/**
 * The Font menu (Figma 258:5828): a search box "Search all Google Fonts", Popular (each in its own typeface, the chosen one
 * indigo with a tick), a line, then "All fonts" alphabetical and filtered by the search. Escape or a press outside closes it.
 */
export function FontMenu({ value, onPick, onClose, anchor }: { value: string; onPick: (family: string, weights: readonly number[]) => void; onClose: () => void; anchor: HTMLElement | null }) {
  const fonts = useFontLibrary()
  useFontVersion(fonts)
  const [query, setQuery] = useState('')
  const [all, setAll] = useState<readonly FontFamily[] | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    for (const [name] of POPULAR_FONTS) void fonts.load(name)
    void loadFamilyList().then((list) => alive && setAll(list))
    return () => {
      alive = false
    }
  }, [fonts])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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

  const popular = useMemo(() => searchFamilies(POPULAR_FONTS, query), [query])
  const rest = useMemo(() => (all ? searchFamilies(all, query) : []), [all, query])

  const scrollRef = useRef<HTMLDivElement>(null)
  useRowPreviews(fonts.previews, scrollRef, rest)

  const row = ([name, weights]: FontFamily, big: boolean) => {
    const on = name === value
    const look = big
      ? { fontFamily: stack(name), fontWeight: weights.includes(700) ? 700 : weights[0] }
      : fonts.previews.isReady(name)
        ? { fontFamily: `"${previewFamily(name)}", Inter, sans-serif` }
        : undefined
    return (
      <li key={`${big ? 'p' : 'a'}-${name}`}>
        <button
          type="button"
          role="option"
          aria-selected={on}
          data-font-row={big ? undefined : name}
          className={['dm-fontmenu__row', big ? 'dm-fontmenu__row--popular' : '', on ? 'dm-fontmenu__row--on' : ''].filter(Boolean).join(' ')}
          style={look}
          onClick={() => onPick(name, weights)}
        >
          {name}
          {on ? <img src={checkIcon} alt="" width={16} height={16} /> : null}
        </button>
      </li>
    )
  }

  // The menu floats above every panel (a panel would cut it off): drawn in the editor root, under the Font field.
  const rect = anchor?.getBoundingClientRect()
  const place = rect ? { left: rect.left / UI_SCALE, top: (rect.bottom + 6 * UI_SCALE) / UI_SCALE } : undefined
  const root = (typeof document !== 'undefined' && document.querySelector('.dm-editor')) || null
  const menu = (
    <div className={root ? 'dm-fontmenu dm-fontmenu--floating' : 'dm-fontmenu'} style={root ? place : undefined} ref={ref} role="dialog" aria-label="Font">
      <label className="dm-fontmenu__search">
        <img src={searchIcon} alt="" width={16} height={16} />
        <input type="search" placeholder="Search all Google Fonts" aria-label="Search all Google Fonts" value={query} autoFocus onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="dm-fontmenu__scroll" ref={scrollRef}>
        {popular.length > 0 ? (
          <>
            <p className="dm-fontmenu__head">Popular</p>
            <ul className="dm-fontmenu__list" role="listbox" aria-label="Popular">
              {popular.map((f) => row(f, true))}
            </ul>
            <div className="dm-fontmenu__line" aria-hidden="true" />
          </>
        ) : null}
        <p className="dm-fontmenu__head">All fonts</p>
        {all === null ? <p className="dm-fontmenu__note">Loading fonts…</p> : null}
        {/* Each name shows in Inter until its own look arrives (10 at a time, letters only), then swaps. */}
        <ul className="dm-fontmenu__list" role="listbox" aria-label="All fonts">
          {rest.map((f) => row(f, false))}
        </ul>
        {all !== null && rest.length === 0 ? <p className="dm-fontmenu__note">No font with that name</p> : null}
      </div>
    </div>
  )
  return root ? createPortal(menu, root) : menu
}
