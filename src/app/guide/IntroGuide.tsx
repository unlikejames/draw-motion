import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Squircle } from '../../ui/Squircle'
import drawIcon from '../../editor/assets/figma/tool-draw-18.svg'
import feelIcon from '../../editor/assets/figma/feel-bounce.svg'
import rocketIcon from '../../editor/assets/figma/top-rocket.svg'
import sneaker from './assets/welcome/sneaker.webp'
import headphones from './assets/welcome/headphones.webp'
import bag from './assets/welcome/bag.webp'
import serum from './assets/welcome/serum.webp'
import watch from './assets/welcome/watch.webp'
import './welcome.css'
import { ARC_PATH, PRICE_PATH, RISE_PATH, TILE, welcomeFrame } from './welcomeMotion'
import { prefersReducedMotion } from '../../editor/ScenePreview'

/** The words on the card (Figma 586:12041, James's copy as he set it in Figma, 3 Dec). */
export const WELCOME = {
  title: ['Create animated posts', 'that stop the scroll'],
  line: 'Draw a path and your product moves along it.',
  rows: ['Draw a line for it to follow', 'Drop in your product and texts', 'Export an MP4 for IG, TikTok or Ads'],
  action: 'Make my first post',
  price: '20% off this week',
  rise: 'New arrivals',
} as const

/** The products that ride the arc, one step apart (Figma-generated photos, no brands). */
export const WELCOME_PRODUCTS: readonly { src: string; name: string }[] = [
  { src: sneaker, name: 'sneaker' },
  { src: headphones, name: 'headphones' },
  { src: bag, name: 'leather bag' },
  { src: serum, name: 'serum' },
  { src: watch, name: 'watch' },
]

const ICONS = [drawIcon, feelIcon, rocketIcon]
const TINTS = ['#6366f1', '#f26b1d', '#16a34a']

/**
 * The welcome card (James, 3 Dec; Figma 586:12041), shown once on the first visit in place of the old five slides. Its art
 * plays one loop, over and over until the card closes: five products ride an arc and pause at each step, "20% off this week"
 * slides in from the left on its own path, holds and slides out, and "New arrivals" rises up its own path under the arc.
 * One action, "Make my first post"; × and Escape close it too. Tab stays inside. With Reduce Motion it still plays, with
 * dissolves in place of travel.
 */
/** Room kept between the card and the window's edges, in CSS px, when it has to shrink. */
export const WELCOME_MARGIN = 24
/** It never shrinks below this, so the words stay readable; a window smaller still scrolls the dim instead. */
export const WELCOME_MIN_SCALE = 0.6

/**
 * How much the welcome card shrinks to fit the window (James, 3 Dec: too tall on some screens): the whole card scales
 * together, art and words alike, so its proportions never change. 1 when it fits.
 */
export function welcomeFit(viewW: number, viewH: number, cardW: number, cardH: number): number {
  if (cardW <= 0 || cardH <= 0) return 1
  const fit = Math.min(1, (viewW - WELCOME_MARGIN * 2) / cardW, (viewH - WELCOME_MARGIN * 2) / cardH)
  return Math.max(WELCOME_MIN_SCALE, Math.round(fit * 1000) / 1000)
}

export function IntroGuide({ onDone }: { onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const art = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)

  // fit the window: measure the card at full size, then shrink it as one piece when the window is too short or narrow
  useLayoutEffect(() => {
    const el = box.current
    if (!el || typeof window === 'undefined') return
    // offsetWidth and offsetHeight are the card's own size in CSS px, before any zoom, so no reset is needed to measure it
    const fit = () => setScale(welcomeFit(window.innerWidth, window.innerHeight, el.offsetWidth, el.offsetHeight))
    fit()
    window.addEventListener('resize', fit)
    // and again when the card itself grows (the font arriving makes it taller than at first paint)
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => fit())
    watch?.observe(el)
    let alive = true
    void document.fonts?.ready.then(() => alive && fit())
    return () => {
      alive = false
      window.removeEventListener('resize', fit)
      watch?.disconnect()
    }
  }, [])

  // the art plays one loop over and over until the card closes; each frame places every part from welcomeFrame (the
  // products exactly on the circle). With reduced motion nothing travels: slots dissolve to the next product, words fade.
  useEffect(() => {
    const el = art.current
    if (!el || typeof requestAnimationFrame !== 'function') return
    const reduced = prefersReducedMotion()
    const products = [...el.querySelectorAll<HTMLElement>('.dm-welcome__product')]
    const price = el.querySelector<HTMLElement>('.dm-welcome__price')
    const rise = el.querySelector<HTMLElement>('.dm-welcome__rise')
    const arcDraw = el.querySelector<SVGRectElement>('.dm-welcome__arcdraw')
    const start = performance.now()
    let frame = 0
    const draw = (now: number) => {
      const f = welcomeFrame(now - start, reduced)
      // reduced motion: the whole arc is there and simply fades in
      arcDraw?.setAttribute('width', String(reduced ? 520 : Math.round(f.arc * 520)))
      if (reduced) arcDraw?.parentElement?.parentElement?.setAttribute('opacity', String(f.arc))
      f.products.forEach((p, i) => {
        const node = products[i]
        if (!node) return
        node.style.transform = `translate(${(p.x - TILE / 2).toFixed(2)}px, ${(p.y - TILE / 2).toFixed(2)}px) rotate(${p.angle.toFixed(2)}deg)`
        node.style.opacity = String(p.opacity)
      })
      if (price) {
        price.style.transform = `translate(calc(-50% + ${f.price.x.toFixed(2)}px), 0)`
        price.style.opacity = String(f.price.opacity)
      }
      if (rise) {
        rise.style.transform = `translate(-50%, ${f.rise.y.toFixed(2)}px)`
        rise.style.opacity = String(f.rise.opacity)
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [])

  // focus goes into the card itself, so no ring shows until someone presses Tab
  useEffect(() => {
    box.current?.focus()
  }, [])

  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onDone()
    } else if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') {
      e.preventDefault()
      onDone()
    } else if (e.key === 'Tab' && box.current) {
      const items = [...box.current.querySelectorAll<HTMLElement>('button')]
      const first = items[0]
      const end = items[items.length - 1]
      if (!first || !end) return
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) {
        e.preventDefault()
        end.focus()
      } else if (!e.shiftKey && document.activeElement === end) {
        e.preventDefault()
        first.focus()
      }
    }
  }

  return (
    <div className="dm-dim dm-dim--blur" onKeyDown={onKey}>
      <Squircle className="dm-guide dm-window dm-welcome" ref={box} shadows="css" style={scale < 1 ? { zoom: scale } : undefined} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="dm-welcome-title" aria-describedby="dm-welcome-line">
        <div className="dm-welcome__art" ref={art} aria-hidden="true">
          <svg className="dm-welcome__paths" width="520" height="300" viewBox="0 0 520 300" fill="none">
            {/* the products' arc (a true circle), the price line's path (the whole width) and the words' path (up from below) */}
            {/* the arc draws itself left to right as the card opens: a clip that widens over it */}
            <clipPath id="dm-welcome-arc-draw">
              <rect className="dm-welcome__arcdraw" x="0" y="0" width="0" height="300" />
            </clipPath>
            <path d={ARC_PATH} strokeWidth="2.5" strokeDasharray="8 8" clipPath="url(#dm-welcome-arc-draw)" />
            <path d={PRICE_PATH} strokeWidth="2" strokeDasharray="6 7" />
            <path d={RISE_PATH} strokeWidth="2" strokeDasharray="6 7" />
          </svg>
          {WELCOME_PRODUCTS.map((p) => (
            <img key={p.name} className="dm-welcome__product" src={p.src} alt="" width={TILE} height={TILE} draggable={false} />
          ))}
          <span className="dm-welcome__price">
            <span className="dm-welcome__dot" />
            {WELCOME.price}
          </span>
          <span className="dm-welcome__rise">{WELCOME.rise}</span>
        </div>
        <button type="button" className="dm-welcome__close" aria-label="Close" onClick={onDone}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M2.5 2.5l9 9M11.5 2.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
        <div className="dm-welcome__body">
          <h2 id="dm-welcome-title" className="dm-welcome__title">
            {WELCOME.title[0]}
            <br />
            {WELCOME.title[1]}
          </h2>
          <p id="dm-welcome-line" className="dm-welcome__line">
            {WELCOME.line}
          </p>
          <ul className="dm-welcome__rows">
            {WELCOME.rows.map((row, i) => (
              <li key={row} className="dm-welcome__row">
                <span className="dm-welcome__icon" style={{ background: TINTS[i] }}>
                  <img src={ICONS[i]} alt="" width={22} height={22} />
                </span>
                {row}
              </li>
            ))}
          </ul>
          <button type="button" className="dm-welcome__go" onClick={onDone}>
            {WELCOME.action}
          </button>
        </div>
      </Squircle>
    </div>
  )
}
