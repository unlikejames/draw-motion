import { useMemo } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { VoiceBeam } from 'voice-glow'
import type { VoiceBeamMotion } from 'voice-glow'
import { Squircle } from '../../ui/Squircle'

/**
 * The prompt box's glow while the AI works (docs/design/ai-effects-reference §1): `voice-glow` (MIT, Jakub Antalik,
 * libraries.dev) with its own `dither` look and its own colours, on the dark theme, with no microphone. A level getter
 * breathes; a motion getter keeps `gather` at 0 and creeps the beam left to right and back (`offset = -cos(PI * t / 6.5)`).
 * The host carries the box's fill, stroke and shadow (class `dm-describe__box`); the content sits above the beam at z 5.
 */
export const CREEP_SECONDS = 6.5

export function glowLevel(seconds: number): number {
  const v = 0.5 + 0.16 * Math.sin(seconds * 2.1) + 0.1 * Math.sin(seconds * 3.7 + 1.3) + 0.06 * Math.sin(seconds * 7.3 + 0.4)
  return Math.max(0.15, Math.min(1, v))
}

/** The beam's motion: still in the middle with reduced motion, else the slow creep. */
export function glowMotion(seconds: number, reduced: boolean): VoiceBeamMotion {
  return { gather: 0, offset: reduced ? 0 : -Math.cos((Math.PI * seconds) / CREEP_SECONDS), stretch: 0, heldLevel: 0, cornerFollow: 0 }
}

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** The prompt box outline (Figma 400:12493): 20 px corners at 60% smoothing, a 1.5 px #B9A4F5 edge inside, the shadow
 * 0 12 32 -8 #290A73 at 35%. */
export const PROMPT_RADIUS = 20
export const PROMPT_STROKE = { width: 1.5, color: '#b9a4f5' } as const
export const PROMPT_SHADOWS = [{ x: 0, y: 12, blur: 32, spread: -8, color: 'rgb(41 10 115 / 35%)' }] as const

export function PromptGlow({ active, className, style, children }: { active: boolean; className: string; style?: CSSProperties; children: ReactNode }) {
  const getters = useMemo(() => {
    const start = performance.now()
    const t = () => (performance.now() - start) / 1000
    return { level: () => glowLevel(t()), motion: () => glowMotion(t(), reducedMotion()) }
    // a new clock each time it starts, so the beam always begins at the left
  }, [active])
  // the smoothed box carries the fill, edge and shadow; the beam fills it while the AI works, clipped to the same outline
  return (
    <Squircle className={className} style={style} radius={PROMPT_RADIUS} stroke={PROMPT_STROKE} shadows={PROMPT_SHADOWS}>
      {active ? (
        <VoiceBeam look="dither" theme="dark" level={getters.level} motion={getters.motion} borderRadius={PROMPT_RADIUS} className="dm-describe__beam">
          {children}
        </VoiceBeam>
      ) : (
        children
      )}
    </Squircle>
  )
}
