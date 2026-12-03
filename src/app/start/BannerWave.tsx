import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { DistortionWave } from 'distortion-waves'
import type { DistortionWaveHandle } from 'distortion-waves'
import { WAVE_PALETTE } from '../../editor/canvas/SceneWave'

/**
 * The banner's distortion wave (James, 3 Dec): the wave's own effect without the front that travels from one side to the
 * other (no lens, blur, swell or colour band crossing it). What stays: the coloured glow running round the banner's edge,
 * the white hairline and the sparkling dots. Fills the banner; its corners clip it. Still for reduced motion (the library
 * does not run it then).
 *
 * It goes back and forth (James, 3 Dec): left to right, and as soon as the glow reaches the right side, while it is still
 * fading there (not after), the next pass sets off from the right towards the left; at the left side the same again.
 */
export const BANNER_WAVE_STYLE = { amplitude: 0, aberration: 0, swell: 0, blur: 0, blurAhead: 0, blurBehind: 0, strength: 0, pull: 0, inhale: 0 }

/** When the next pass sets off, in ms after this one: the glow has reached the far side (about 1.25 s in) and is fading there (to about 1.65 s). By the time the same wave goes again (2.8 s) its last pass has cleared. */
export const BANNER_WAVE_TURN_MS = 1400

export type WaveSide = 'left' | 'right'

/**
 * Where a pass starts, in the wave element's own CSS pixels: a thin strip just outside the left or the right edge, as tall
 * as the library's own horizontal source (half the height, at most 240), so it grows across to the other side.
 */
export function bannerWaveSource(side: WaveSide, width: number, height: number): { x: number; y: number; w: number; h: number } {
  const h = Math.min(height * 0.5, 240)
  return { x: side === 'left' ? -20 : width - 20, y: (height - h) / 2, w: 40, h }
}

export function BannerWave({ children }: { children: ReactNode }) {
  // two waves take turns, so a new pass can set off while the last one is still fading at the other side: a play() starts
  // its own wave over, so one wave alone would cut its fade short. The second has nothing in it and sits on top.
  const one = useRef<DistortionWaveHandle>(null)
  const two = useRef<DistortionWaveHandle>(null)
  useEffect(() => {
    let turn = 0
    let timer = 0
    const pass = () => {
      const side: WaveSide = turn % 2 === 0 ? 'left' : 'right'
      const handle = (turn % 2 === 0 ? one : two).current
      const root = (handle?.controller as { root?: HTMLElement } | null | undefined)?.root
      const box = root?.getBoundingClientRect()
      handle?.play(box && box.width > 0 ? { source: bannerWaveSource(side, box.width, box.height) } : undefined)
      turn += 1
      timer = window.setTimeout(pass, BANNER_WAVE_TURN_MS)
    }
    // play on the next frame, once the wave has its element (it misses a play() made in the same commit)
    const raf = requestAnimationFrame(pass)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(timer)
    }
  }, [])
  if (typeof ResizeObserver === 'undefined') return <div className="dm-start__wave">{children}</div>
  const common = { type: 'horizontal', palette: WAVE_PALETTE, reducedMotion: 'system', cornerRadius: 32, waveStyle: BANNER_WAVE_STYLE } as const
  return (
    <>
      <DistortionWave ref={one} className="dm-start__wave" {...common}>
        {children}
      </DistortionWave>
      <DistortionWave ref={two} className="dm-start__wave dm-start__wave--echo" aria-hidden="true" {...common} />
    </>
  )
}
