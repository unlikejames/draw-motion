import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { DistortionWave } from 'distortion-waves'
import type { DistortionWaveHandle } from 'distortion-waves'
import { WAVE_PALETTE } from '../../editor/canvas/SceneWave'

/**
 * The banner's distortion wave (James, 3 Dec): the wave's own effect without the front that travels from one side to the
 * other (no lens, blur, swell or colour band crossing it). What stays: the coloured glow running round the banner's edge,
 * the white hairline and the sparkling dots, round and round in a loop. Fills the banner; its corners clip it. Still for
 * reduced motion.
 */
export const BANNER_WAVE_STYLE = { amplitude: 0, aberration: 0, swell: 0, blur: 0, blurAhead: 0, blurBehind: 0, strength: 0, pull: 0, inhale: 0 }

/** The breath between one pass and the next, in milliseconds. */
export const BANNER_WAVE_REST_MS = 400

export function BannerWave({ children }: { children: ReactNode }) {
  const wave = useRef<DistortionWaveHandle>(null)
  const timer = useRef(0)
  useEffect(() => {
    // play on the next frame, once the wave has its element (it misses a play() made in the same commit)
    const raf = requestAnimationFrame(() => wave.current?.play())
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(timer.current)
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
      onFinish={() => {
        timer.current = window.setTimeout(() => wave.current?.play(), BANNER_WAVE_REST_MS)
      }}
    >
      {children}
    </DistortionWave>
  )
}
