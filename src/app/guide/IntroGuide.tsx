import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { prefersReducedMotion } from '../../editor/ScenePreview'
import { Squircle } from '../../ui/Squircle'
import slide1 from './assets/slide1.svg?raw'
import slide2 from './assets/slide2.svg?raw'
import slide3 from './assets/slide3.svg?raw'
import slide4 from './assets/slide4.svg?raw'
import slide5 from './assets/slide5.svg?raw'

/**
 * A slide's picture as markup to draw inline, so its parts can move (the `dm-ga-*` classes). Its ids get the slide's own
 * prefix, so they never clash with another picture on the page. The markup is the project's own Figma export.
 */
export function slideMarkup(svg: string, slide: number): string {
  return svg.replaceAll('_18_598', `_dm-guide-${slide}`)
}

/**
 * The five slides of the intro guide (Figma 338:7960, slide 1 over the start screen 338:7594). Each picture is the slide's
 * 520 x 240 illustration exported from Figma (the banner gradient with its picture; only slide 1 has the lavender glow),
 * with the parts its animation moves tagged (James, 2026-11-27).
 */
export const SLIDES: readonly { title: string; line: string; picture: string }[] = [
  { title: 'Welcome to Draw Motion', line: 'Make a short product video by drawing how it moves. No timeline, no keyframes.', picture: slide1 },
  { title: 'Pick a size', line: 'Reel for TikTok, Reels and Status. Post for the feed. Wide for YouTube.', picture: slide2 },
  { title: 'Draw how it moves', line: 'Draw a line on the scene. Your product follows it from start to end.', picture: slide3 },
  { title: 'Give it a feel', line: 'Glide, Bounce, Zip or Steady. Add a pause to stop it where you want it seen.', picture: slide4 },
  { title: 'Export and post', line: 'Press Export to get an MP4, ready for TikTok, Reels or WhatsApp Status.', picture: slide5 },
]

/**
 * The intro guide (Figma 338:7960): one slide at a time on the shared dim, 520 wide. "N of 5", the title, one line, the dots,
 * Skip and Next ("Start creating" on the last). Enter or → goes on, ← goes back, Escape skips; Tab stays inside. `onDone`
 * runs on Skip, Escape and "Start creating" (the caller remembers it was seen). No slide animation with reduced motion.
 */
export function IntroGuide({ onDone }: { onDone: () => void }) {
  const [at, setAt] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const slide = SLIDES[at] ?? SLIDES[0]
  const last = at === SLIDES.length - 1
  const calm = prefersReducedMotion()

  // focus goes into the guide itself, not a button, so no focus ring shows until someone presses Tab (:focus-visible)
  useEffect(() => {
    box.current?.focus()
  }, [])

  const next = () => (last ? onDone() : setAt((a) => a + 1))
  const back = () => setAt((a) => Math.max(0, a - 1))

  // Chrome shows :focus-visible on a focused button after any key press. Unless the button was reached with Tab,
  // the arrow keys hand focus back to the guide box, so the ring only ever follows Tab (James, 2026-11-27).
  const tabbed = useRef(false)
  const calmFocus = () => {
    if (!tabbed.current && document.activeElement !== box.current) box.current?.focus()
  }

  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onDone()
    } else if (e.key === 'ArrowRight' || (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON')) {
      e.preventDefault()
      calmFocus()
      next()
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      calmFocus()
      back()
    } else if (e.key === 'Tab' && box.current) {
      tabbed.current = true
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
    <div className="dm-dim dm-dim--blur" onKeyDown={onKey} onPointerDown={() => (tabbed.current = false)}>
      {/* 28 px corners at 60% smoothing; the CSS shadow is drawn on that outline */}
      <Squircle className="dm-guide dm-window" ref={box} shadows="css" tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="dm-guide-title" aria-describedby="dm-guide-line">
        {/* key: a new slide mounts a new picture, so its animation starts fresh; only the open slide is drawn */}
        <div
          key={at}
          className={calm ? 'dm-guide__picture' : `dm-guide__picture dm-guide__picture--in dm-guide__art--live dm-guide__art--${at + 1}`}
          aria-hidden="true"
          dangerouslySetInnerHTML={{ __html: slideMarkup(slide.picture, at + 1) }}
        />
        <div className="dm-guide__content">
          <p className="dm-guide__count">
            {at + 1} of {SLIDES.length}
          </p>
          <h2 id="dm-guide-title" className="dm-guide__title">
            {slide.title}
          </h2>
          <p id="dm-guide-line" className="dm-guide__line">
            {slide.line}
          </p>
          <div className="dm-guide__footer">
            <span className="dm-guide__dots" aria-hidden="true">
              {SLIDES.map((_, i) => (
                <span key={i} className={i === at ? 'dm-guide__dot dm-guide__dot--on' : 'dm-guide__dot'} />
              ))}
            </span>
            <span className="dm-guide__buttons">
              {last ? null : (
                <button type="button" className="dm-pill dm-guide__skip" onClick={onDone}>
                  <span className="dm-pill__label">Skip</span>
                </button>
              )}
              <button type="button" className="dm-pill dm-guide__next" onClick={next}>
                <span className="dm-pill__label">{last ? 'Start creating' : 'Next'}</span>
              </button>
            </span>
          </div>
        </div>
      </Squircle>
    </div>
  )
}
