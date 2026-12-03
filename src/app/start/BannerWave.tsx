import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { DistortionWave } from 'distortion-waves'
import type { DistortionWaveHandle } from 'distortion-waves'
import { WAVE_PALETTE } from '../../editor/canvas/SceneWave'

/**
 * The banner's distortion wave (James, 3 Dec): the wave's own effect without the front that travels from one side to the
 * other (no lens, blur, swell or colour band crossing it). What stays: the coloured glow running round the banner's edge,
 * the white hairline and the sparkling dots, slowly and without a break, on a beat of its own (not the title's). Fills the banner; its corners clip it. Still for
 * reduced motion.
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
  // about twice as slow as the wave's own timing, so the glow drifts round on its own beat, never with the title's words
  anticipation: 0.2,
  travel: 4.8,
  rimFade: 5.5,
  hairlineLinger: 1,
  hairlineFade: 5,
  particleLife: 3.6,
}

/**
 * A new pass starts this often, as the last one is fading (James, 3 Dec: never more than a second without the glow). The
 * pass itself runs longer, mostly as an invisible tail, so waiting for it to finish left gaps of four or five seconds.
 */
export const BANNER_WAVE_EVERY_MS = 2200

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
