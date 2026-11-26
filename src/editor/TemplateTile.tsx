import type { ReactNode } from 'react'
import type { ImageStore } from '../render/imageStore'
import type { FormatId, Scene } from '../render/scene'
import { closestFormat } from '../templates/templates'
import instagramLogo from './assets/mockup/instagram.svg'
import roundIcon from './assets/mockup/round-icon.svg'
import youtubeLogo from './assets/mockup/youtube.svg'
import { ScenePreview } from './ScenePreview'

/** The tile (Figma v8 310:613): 188 x 188. The New scene window draws the same tile at 136 (Figma 305:704). */
export const TILE = 188

/** The little screen inside each mockup, where the template is drawn (Figma 310:624, 312:5840, 312:6260). */
export const SCREEN: Record<FormatId, { width: number; height: number }> = {
  reel: { width: 84, height: 154 },
  post: { width: 92, height: 115 },
  wide: { width: 140, height: 79 },
}

/** The dashed outline of Blank canvas (Figma 310:614, 312:5830, 312:6251). */
const BLANK: Record<FormatId, { width: number; height: number }> = {
  reel: { width: 90, height: 160 },
  post: { width: 124, height: 155 },
  wide: { width: 160, height: 90 },
}

/** The mockup for a size: the closest preset's (a custom size gets the one nearest its shape). */
export function mockupFor(size: { width: number; height: number }): FormatId {
  return closestFormat(size)
}

/** Blank canvas's dashed outline: Figma's for the presets; a custom size fitted into 160 x 160. */
export function blankOutline(size: { width: number; height: number }, kind: FormatId): { width: number; height: number } {
  const preset = BLANK[kind]
  const r = size.width / size.height
  const presetR = preset.width / preset.height
  if (Math.abs(r - presetR) < 0.02) return preset
  const k = Math.min(160 / size.width, 160 / size.height)
  return { width: Math.round(size.width * k), height: Math.round(size.height * k) }
}

/** A flat white screen with skeleton lines, the way each format looks where it is posted (Figma "Mockup/..." frames). */
function Mockup({ kind, children }: { kind: FormatId; children: ReactNode }) {
  if (kind === 'reel') {
    return (
      <span className="dm-ttile__reel">
        <span className="dm-ttile__screen" style={SCREEN.reel}>
          {children}
          <img className="dm-ttile__ig dm-ttile__ig--reel" src={instagramLogo} alt="" width={12} height={12} />
          {[0, 1, 2].map((i) => (
            <img key={i} className="dm-ttile__round" src={roundIcon} alt="" width={13} height={13} style={{ top: 77 + i * 15 }} />
          ))}
          <span className="dm-ttile__bar dm-ttile__bar--light" style={{ top: 134, width: 44 }} />
          <span className="dm-ttile__bar dm-ttile__bar--lighter" style={{ top: 142, width: 28 }} />
        </span>
      </span>
    )
  }
  const post = kind === 'post'
  return (
    <span className="dm-ttile__card">
      <span className="dm-ttile__head">
        {post ? <img src={instagramLogo} alt="" width={10} height={10} /> : <img src={youtubeLogo} alt="" width={13} height={9.1} />}
        <span className="dm-ttile__skel" style={{ width: post ? 37 : 56 }} />
      </span>
      <span className="dm-ttile__screen dm-ttile__screen--card" style={SCREEN[kind]}>
        {children}
      </span>
      <span className="dm-ttile__caption">
        <span className="dm-ttile__skel" style={{ width: post ? 69 : 105 }} />
        <span className="dm-ttile__skel dm-ttile__skel--soft" style={{ width: post ? 46 : 70 }} />
      </span>
    </span>
  )
}

/**
 * A square template tile (Figma v8 310:613, James 2026-11-26): #1C1917, 14 px corners, and inside a flat screen at the picked
 * size with the template drawn live in it (cut to fill the screen). Blank canvas is a dashed outline of the shape with a round +.
 * `scale` draws it smaller (the New scene window's 136 tiles). `state`: hover shows the purple edge (and `overlay`, the start
 * screen's "Use template"); picked shows the New scene window's chosen edge.
 */
export function TemplateTile({ size, scene, images, version, playing, scale = 1, state = 'idle', overlay, tone = 'solid' }: { size: { width: number; height: number }; scene: Scene | null; images: ImageStore; version: number; playing: boolean; scale?: number; state?: 'idle' | 'hover' | 'picked'; overlay?: ReactNode; tone?: 'solid' | 'glass' }) {
  const kind = mockupFor(size)
  const outline = blankOutline(size, kind)
  const screen = SCREEN[kind]
  return (
    <span className={`dm-ttile dm-ttile--${tone} dm-ttile--${state}`} style={scale === 1 ? undefined : { zoom: scale }} data-mockup={scene ? kind : 'blank'}>
      <span className="dm-ttile__inner">
        {scene ? (
          <Mockup kind={kind}>
            <ScenePreview scene={scene} width={screen.width} height={screen.height} images={images} version={version} playing={playing} fit="cover" />
          </Mockup>
        ) : (
          <>
            <span className="dm-ttile__blank" style={outline} />
            <span className="dm-ttile__plus" />
          </>
        )}
        {overlay}
      </span>
    </span>
  )
}
