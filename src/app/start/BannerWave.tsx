import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { DistortionWave, defaultStyle, duration } from 'distortion-waves'
import type { DistortionWaveHandle } from 'distortion-waves'
import { WAVE_PALETTE } from '../../editor/canvas/SceneWave'

/**
 * The banner's distortion wave (James, 3 Dec): the wave's own effect without the front that travels from one side to the
 * other (no lens, blur, swell or colour band crossing it). What stays: the coloured glow running round the banner's edge,
 * the white hairline and the sparkling dots. A new pass starts as soon as the last one's glow has faded, so there is no
 * long empty wait between passes (that invisible tail was the 4 to 5 s gap) and nothing visible is ever cut off. Fills the banner; its corners clip it. Still for reduced motion.
 */
export const BANNER_WAVE_STYLE = {
  amplitude: 0,
  aberration: 0,
  swell: 0,
  blur: 0,
  blurAhead: 0,
  blurBehind: 0,
  strength: 0,
  pull: 0,
  inhale: 0,
  anticipation: 0.3,
  travel: 4.8,
  rimFade: 2.4,
  hairlineLinger: 0.6,
  hairlineFade: 2.4,
  particleLife: 2.4,
}

/**
 * The next pass starts when this share of a pass has run: by then its glow has faded and only an invisible tail is left,
 * so starting again cuts nothing you can see and leaves no empty wait.
 */
export const BANNER_WAVE_NEXT_AT = 0.66
/** How often a pass starts, in milliseconds (the library's own length for this style, times BANNER_WAVE_NEXT_AT). */
export const BANNER_WAVE_EVERY_MS = Math.round(duration({ ...defaultStyle('horizontal'), ...BANNER_WAVE_STYLE }) * BANNER_WAVE_NEXT_AT * 1000)

export function BannerWave({ children }: { children: ReactNode }) {
  const wave = useRef<DistortionWaveHandle>(null)
  const timer = useRef(0)
  useEffect(() => {
    // play on the next frame, once the wave has its element (it misses a play() made in the same commit)
    const raf = requestAnimationFrame(() => wave.current?.play())
    timer.current = window.setInterval(() => wave.current?.play(), BANNER_WAVE_EVERY_MS)
    return () => {
      cancelAnimationFrame(raf)
      window.clearInterval(timer.current)
    }
  }, [])
  if (typeof ResizeObserver === 'undefined') return <div className="dm-start__wave">{children}</div>
  return (
    <DistortionWave
      ref={wave}
      className="dm-start__wave"
      type="horizontal"
      palette={WAVE_PALETTE}
      reducedMotion="system"
      cornerRadius={32}
      waveStyle={BANNER_WAVE_STYLE}
    >
      {children}
    </DistortionWave>
  )
}
