import { forwardRef } from 'react'
import type { ReactNode } from 'react'
import { DistortionWave } from 'distortion-waves'
import type { DistortionWaveHandle } from 'distortion-waves'
import { WAVE_PALETTE } from '../../editor/canvas/SceneWave'

/**
 * The banner's distortion wave (James, 3 Dec), each time the title's word changes: the wave's own effect without the front
 * that travels from one side to the other (no lens, blur, swell or colour band crossing it). What stays: the coloured glow
 * running round the banner's edge, the white hairline and the sparkling dots. Fills the banner; its corners clip it. Still
 * for reduced motion.
 */
export const BANNER_WAVE_STYLE = { amplitude: 0, aberration: 0, swell: 0, blur: 0, blurAhead: 0, blurBehind: 0, strength: 0, pull: 0, inhale: 0 }

export const BannerWave = forwardRef<DistortionWaveHandle, { children: ReactNode }>(function BannerWave({ children }, ref) {
  if (typeof ResizeObserver === 'undefined') return <div className="dm-start__wave">{children}</div>
  return (
    <DistortionWave ref={ref} className="dm-start__wave" type="horizontal" palette={WAVE_PALETTE} reducedMotion="system" cornerRadius={32} waveStyle={BANNER_WAVE_STYLE}>
      {children}
    </DistortionWave>
  )
})
