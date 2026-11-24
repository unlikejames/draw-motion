import { useEffect, useRef } from 'react'
import nightSky from '../assets/night-sky.svg'
import shootingStar from '../assets/shooting-star.svg'
import { FLIGHT_MS, STAR_HEIGHT, STAR_WIDTH, flightKeyframes, gapAfterMs, pickStart, remainingAfterPause, starsEnabled } from './shootingStar'
import type { Rect } from './shootingStar'

/**
 * The night sky (Figma "Night sky (haunted)", 200:624): 1440 x 280, pinned to the top, full width, behind every panel and bar.
 * Static, decorative, hidden from screen readers, and only in the editor window: it is never drawn into an export.
 * The shooting stars fly in the same layer.
 */
export function NightSky({ getObstacles, random = Math.random }: { getObstacles?: () => Rect[]; random?: () => number }) {
  return (
    <div className="dm-sky" aria-hidden="true">
      <img className="dm-sky__picture" src={nightSky} alt="" draggable={false} />
      <ShootingStars getObstacles={getObstacles} random={random} />
    </div>
  )
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * One star element, flown again and again on a timer. The first star shoots at once, then the waits alternate 7 s and 5 s.
 * Off for reduced motion; waits while the tab is hidden; moves only transform, clip and opacity, so it never slows the canvas.
 */
export function ShootingStars({ getObstacles, random = Math.random }: { getObstacles?: () => Rect[]; random?: () => number }) {
  const star = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const el = star.current
    if (!el || !starsEnabled(prefersReducedMotion())) return
    let index = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let dueAt = 0
    let animation: Animation | undefined

    const shoot = () => {
      const host = el.parentElement
      const origin = host?.getBoundingClientRect()
      // The sky is drawn at the UI scale (CSS zoom), so the star moves in sky units: screen pixels divided by that scale.
      // Its own layout width (offsetWidth) against its width on screen gives the scale; 1 when the page has no layout.
      const k = origin && host && host.offsetWidth > 0 && origin.width > 0 ? origin.width / host.offsetWidth : 1
      const width = (origin?.width || window.innerWidth) / k
      // obstacles come in window coordinates; the sky starts at the window's top left
      const obstacles = (getObstacles?.() ?? []).map((r) => ({
        left: (r.left - (origin?.left ?? 0)) / k,
        right: (r.right - (origin?.left ?? 0)) / k,
        top: (r.top - (origin?.top ?? 0)) / k,
        bottom: (r.bottom - (origin?.top ?? 0)) / k,
      }))
      const start = pickStart(random, width, obstacles)
      if (start && typeof el.animate === 'function') {
        animation?.cancel()
        animation = el.animate(flightKeyframes(start), { duration: FLIGHT_MS, fill: 'both' })
      }
      const gap = gapAfterMs(index)
      index += 1
      wait(gap)
    }

    const wait = (ms: number) => {
      dueAt = Date.now() + ms
      timer = setTimeout(shoot, ms)
    }

    let pausedAt = 0
    const onVisibility = () => {
      if (document.hidden) {
        pausedAt = Date.now()
        if (timer !== undefined) clearTimeout(timer)
        timer = undefined
        animation?.cancel()
      } else if (timer === undefined) {
        wait(remainingAfterPause(dueAt, pausedAt))
      }
    }

    document.addEventListener('visibilitychange', onVisibility)
    // the first star shoots as soon as the editor opens
    if (!document.hidden) wait(0)
    else {
      dueAt = Date.now()
      pausedAt = dueAt
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      if (timer !== undefined) clearTimeout(timer)
      animation?.cancel()
    }
    // the star element and the two helpers never change while the sky is on screen
  }, [])

  return <img ref={star} className="dm-sky__star" src={shootingStar} alt="" width={STAR_WIDTH} height={STAR_HEIGHT} draggable={false} />
}
