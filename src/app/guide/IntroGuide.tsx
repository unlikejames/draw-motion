import { useEffect, useRef } from 'react'
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from 'react'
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

/** The words on the card (Figma 586:12041, James's copy, 3 Dec). */
export const WELCOME = {
  title: ['Create animated posts', 'that stop the scroll'],
  line: 'Draw a path and your product moves along it.',
  rows: ['Draw a line for it to follow', 'Drop in your product, price and words', 'Export an MP4 for Reels, TikTok or Status'],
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

/** The arc the products ride, in the art's own 520 x 232 box (Figma 588:11674). */
export const WELCOME_ARC = 'M-30 250Q260 -30 550 250'

const ICONS = [drawIcon, feelIcon, rocketIcon]
const TINTS = ['#6366f1', '#f26b1d', '#16a34a']

/**
 * The welcome card (James, 3 Dec; Figma 586:12041), shown once on the first visit in place of the old five slides. Its art
 * plays one loop, over and over until the card closes: five products ride an arc and pause at each step, "20% off this week"
 * slides in from the left on its own path, holds and slides out, and "New arrivals" rises up its own path under the arc.
 * One action, "Make my first post"; × and Escape close it too. Tab stays inside. Still for Reduce Motion.
 */
export function IntroGuide({ onDone }: { onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null)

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
      <Squircle className="dm-guide dm-window dm-welcome" ref={box} shadows="css" tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="dm-welcome-title" aria-describedby="dm-welcome-line">
        <div className="dm-welcome__art" aria-hidden="true">
          <svg className="dm-welcome__paths" width="520" height="232" viewBox="0 0 520 232" fill="none">
            {/* the products' arc, the price line's path (enters from the left) and the words' path (rises from below) */}
            <path d={WELCOME_ARC} stroke="white" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" strokeDasharray="8 8" />
            <path d="M-40 34H320" stroke="white" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" strokeDasharray="6 7" />
            <path d="M260 262V214" stroke="white" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" strokeDasharray="6 7" />
          </svg>
          {WELCOME_PRODUCTS.map((p, i) => (
            <img key={p.name} className="dm-welcome__product" src={p.src} alt="" width={96} height={96} draggable={false} style={{ '--i': i, offsetPath: `path('${WELCOME_ARC}')` } as CSSProperties} />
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
