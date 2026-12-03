import { forwardRef } from 'react'
import type { ReactNode } from 'react'
import { DistortionWave } from 'distortion-waves'
import type { DistortionWaveHandle } from 'distortion-waves'
import { WAVE_PALETTE } from '../../editor/canvas/SceneWave'

/**
 * The banner's distortion wave (James, 3 Dec): the same wave as a new scene's, crossing from the left like a cursor each time
 * the title's word changes. No revealed view, so nothing is wiped: the wave bends, blurs and colours the banner as it passes
 * and leaves it as it was. Fills the banner; the banner's own corners clip it. Still for reduced motion.
 */
export const BannerWave = forwardRef<DistortionWaveHandle, { children: ReactNode }>(function BannerWave({ children }, ref) {
  if (typeof ResizeObserver === 'undefined') return <div className="dm-start__wave">{children}</div>
  return (
    <DistortionWave ref={ref} className="dm-start__wave" type="horizontal" palette={WAVE_PALETTE} reducedMotion="system" cornerRadius={32}>
      {children}
    </DistortionWave>
  )
})
