import { useEffect, useRef, useState } from 'react'
import { DistortionWave } from 'distortion-waves'
import type { DistortionWaveHandle, Palette } from 'distortion-waves'

/**
 * The wave when a new scene is created (docs/design/ai-effects-reference §3): `distortion-waves` (MIT, Jakub Antalik,
 * libraries.dev/waves), `type="center"`: a ring opens from the middle of the new scene and passes round it, in the
 * reference palette. Only the colour is drawn (`capture={false}`), over the scene, so the canvas and its tools stay as
 * they are. Without WebGL 2, or with reduced motion, the library crossfades instead.
 */
export const WAVE_PALETTE: Palette = {
  colors: [
    [185, 164, 245],
    [107, 63, 216],
    [201, 59, 214],
    [240, 122, 40],
    [232, 91, 180],
    [139, 108, 240],
    [245, 160, 74],
  ],
  ahead: [232, 91, 180],
  behind: [139, 108, 240],
}

export interface WaveRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/**
 * In development, `?wave=0.4` holds the wave at that point of its run over the scene, for the screenshot check
 * (`?stagewave=0.4` does the same for the result stage's wave, as a new version arrives).
 */
export function devWaveScrub(search: string = typeof window === 'undefined' ? '' : window.location.search, key = 'wave'): number | null {
  if (!import.meta.env.DEV) return null
  const v = new URLSearchParams(search).get(key)
  const n = v === null ? NaN : Number(v)
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : null
}

/** Set just before the editor opens a new blank scene from the start screen, so that scene lands with the wave too. */
let landingNext = false
export function landNextScene(): void {
  landingNext = true
}

/**
 * Plays once each time the number of scenes goes up (Create scene), and once when a blank scene opens from the start
 * screen (James, 2 Dec); switching or removing scenes plays nothing.
 */
export function SceneWave({ rect, count }: { rect: WaveRect | null; count: number }) {
  const before = useRef(count)
  // read here, cleared after mount (React may run this twice in development)
  const [run, setRun] = useState(() => (landingNext ? 1 : 0))
  useEffect(() => {
    landingNext = false
  }, [])
  const wave = useRef<DistortionWaveHandle>(null)

  useEffect(() => {
    if (count > before.current) setRun((n) => n + 1)
    before.current = count
  }, [count])

  // played on the next frame: started in the same commit as its mount, the wave does not run (seen in Chrome, 2 Dec)
  // (and only once the scene has a place on screen: a scene opened from the start screen gets it a moment later)
  const placed = rect !== null
  useEffect(() => {
    if (run === 0 || !placed) return
    const id = requestAnimationFrame(() => wave.current?.play())
    return () => cancelAnimationFrame(id)
  }, [run, placed])

  const held = devWaveScrub()
  // the library needs ResizeObserver (every browser we support has it; the test DOM has not)
  if ((run === 0 && held === null) || !rect || typeof ResizeObserver === 'undefined') return null
  const source = { x: rect.width / 2 - 20, y: rect.height / 2 - 20, w: 40, h: 40 }
  return (
    <DistortionWave
      key={run}
      ref={wave}
      className="dm-scene-wave"
      data-testid="scene-wave"
      aria-hidden="true"
      type="center"
      palette={WAVE_PALETTE}
      source={source}
      capture={false}
      reducedMotion="system"
      scrub={held}
      onFinish={() => setRun(0)}
      style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
    />
  )
}
