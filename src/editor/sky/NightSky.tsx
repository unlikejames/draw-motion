import { useEffect, useRef } from 'react'
import nightSkyClouds from '../assets/night-sky-clouds.svg'
import shootingStar from '../assets/shooting-star.svg'
import { FLIGHT_MS, SHOWER_COUNT, STAR_HEIGHT, STAR_WIDTH, flightKeyframes, gapAfterMs, pickStart, remainingAfterPause, showerFirstDelayMs, showerGapMs, starsEnabled } from './shootingStar'
import type { Rect } from './shootingStar'
import { pieceStyle } from './skyLayout'
import { SKY_PIECES } from './skyPieces'

/**
 * The night sky (Figma "Night sky (haunted)", 200:624): 1440 x 280, pinned to the top, full width, behind every panel and bar.
 * Only the cloud bank stretches sideways to the window. The moon, stars, sparkles and bats keep their exact Figma shape and
 * size: the moon is placed from the right edge, the rest keep their place relative to the width (see skyLayout.ts).
 * Static, decorative, hidden from screen readers, and only in the editor window: it is never drawn into an export.
 * The shooting stars fly in the same layer.
 */
export function NightSky({ getObstacles, random = Math.random, shower = false }: { getObstacles?: () => Rect[]; random?: () => number; shower?: boolean }) {
  return (
    <div className="dm-sky" aria-hidden="true">
      <img className="dm-sky__picture" src={nightSkyClouds} alt="" draggable={false} />
      {SKY_PIECES.map((piece) => (
        <svg
          key={piece.id}
          className={`dm-sky__piece dm-sky__piece--${piece.kind}`}
          data-piece={piece.id}
          style={pieceStyle(piece)}
          width={piece.w}
          height={piece.h}
          viewBox={`${piece.x} ${piece.y} ${piece.w} ${piece.h}`}
          aria-hidden="true"
          focusable="false"
        >
          <path d={piece.d} fill={piece.fill} fillOpacity={piece.opacity} />
        </svg>
      ))}
      <ShootingStars getObstacles={getObstacles} random={random} shower={shower} />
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
export function ShootingStars({ getObstacles, random = Math.random, shower = false }: { getObstacles?: () => Rect[]; random?: () => number; shower?: boolean }) {
  if (!shower) return <StarLoop getObstacles={getObstacles} random={random} firstDelayMs={0} gapAfter={gapAfterMs} />
  // the start screen: a few stars at a time, each on its own loop (shootingStar.ts, SHOWER_*)
  return (
    <>
      {Array.from({ length: SHOWER_COUNT }, (_, i) => (
        <StarLoop key={i} getObstacles={getObstacles} random={random} firstDelayMs={showerFirstDelayMs(i)} gapAfter={() => showerGapMs(random)} />
      ))}
    </>
  )
}

function StarLoop({ getObstacles, random, firstDelayMs, gapAfter }: { getObstacles?: () => Rect[]; random: () => number; firstDelayMs: number; gapAfter: (index: number) => number }) {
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
      const gap = gapAfter(index)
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
    // the first star shoots as soon as the editor opens (in a shower, each star a little after the one before)
    if (!document.hidden) wait(firstDelayMs)
    else {
      dueAt = Date.now() + firstDelayMs
      pausedAt = Date.now()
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
