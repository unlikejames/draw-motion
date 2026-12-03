import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { ImageStore } from '../render/imageStore'
import type { FormatId, Scene } from '../render/scene'
import { imageIdsOf } from '../render/scene'
import { closestFormat } from '../templates/templates'
import instagramLogo from './assets/mockup/instagram.svg'
import roundIcon from './assets/mockup/round-icon.svg'
import youtubeLogo from './assets/mockup/youtube.svg'
import { ScenePreview } from './ScenePreview'
import { FontLibrary, fontsInScene } from './fonts/fonts'
import { useFontVersion, useSceneFonts } from './fonts/FontContext'

/** One font library for every template tile (outside the editor there is no project library yet). */
const previewFonts = typeof document === 'undefined' ? new FontLibrary(null) : new FontLibrary()
const EMPTY_SCENE: Scene = { width: 1, height: 1, background: '#000', paths: [], objects: [] }
import { clipPathOf, ringPath, squirclePath } from '../ui/squirclePath'
import { Squircle } from '../ui/Squircle'

/** The mockups' shadow (Figma 310:623): 0 6 14 black 35%, on their smoothed outline. */
const MOCKUP_SHADOW = [{ x: 0, y: 6, blur: 14, color: 'rgb(0 0 0 / 35%)' }] as const

/** The tile (Figma v8 310:613): 188 x 188. The New scene window draws the same tile at 136 (Figma 305:704). */
export const TILE = 188
/** 14 px corners at Figma's 60% smoothing (400:12545); 10 at 136 in the New scene window. */
export const TILE_RADIUS = 14
export const TILE_PATH = squirclePath(TILE, TILE, TILE_RADIUS)
/** The soft white 5% ring: 6 px on the start screen (400:12545); 6 px on screen at 136 in New scene, so 6 x 188/136 here. */
export const SOLID_RING = { spread: 6, d: ringPath(TILE, TILE, TILE_RADIUS, 6) }
export const GLASS_RING = { spread: 8.294, d: ringPath(TILE, TILE, TILE_RADIUS, 8.294) }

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
// while its pictures and fonts load, the whole mockup is a placeholder with a slow light passing over it (James, 3 Dec:
// a proper skeleton, the way Apple's apps wait); it fades away when the tile is ready
function Loading({ ready }: { ready: boolean }) {
  return (
    <span className="dm-ttile__loading" data-ready={ready ? 'true' : 'false'} aria-hidden="true">
      <span className="dm-ttile__lblock" />
      <span className="dm-ttile__lbar" />
      <span className="dm-ttile__lbar dm-ttile__lbar--short" />
    </span>
  )
}

/** The largest box a project's own picture fills inside the tile (James, 3 Dec: projects show the work alone, no mockup). */
export const BARE_BOX = 156

/** A project's scene fitted into BARE_BOX at its own shape. */
export function bareSize(size: { width: number; height: number }): { width: number; height: number } {
  const k = Math.min(BARE_BOX / size.width, BARE_BOX / size.height)
  return { width: Math.round(size.width * k), height: Math.round(size.height * k) }
}

function Mockup({ kind, ready = true, children: art }: { kind: FormatId; ready?: boolean; children: ReactNode }) {
  const children = art
  const loading = <Loading ready={ready} />
  if (kind === 'reel') {
    return (
      <Squircle as="span" className="dm-ttile__reel" radius={11} shadows={MOCKUP_SHADOW}>
        <Squircle as="span" className="dm-ttile__screen" radius={8} style={SCREEN.reel}>
          {children}
          <img className="dm-ttile__ig dm-ttile__ig--reel" src={instagramLogo} alt="" width={12} height={12} />
          {[0, 1, 2].map((i) => (
            <img key={i} className="dm-ttile__round" src={roundIcon} alt="" width={13} height={13} style={{ top: 77 + i * 15 }} />
          ))}
          <span className="dm-ttile__bar dm-ttile__bar--light" style={{ top: 134, width: 44 }} />
          <span className="dm-ttile__bar dm-ttile__bar--lighter" style={{ top: 142, width: 28 }} />
        </Squircle>
        {loading}
      </Squircle>
    )
  }
  const post = kind === 'post'
  return (
    <Squircle as="span" className="dm-ttile__card" radius={8} shadows={MOCKUP_SHADOW}>
      <span className="dm-ttile__head">
        {post ? <img src={instagramLogo} alt="" width={10} height={10} /> : <img src={youtubeLogo} alt="" width={13} height={9.1} />}
        <span className="dm-ttile__skel" style={{ width: post ? 37 : 56 }} />
      </span>
      <Squircle as="span" className="dm-ttile__screen dm-ttile__screen--card" radius={4} style={SCREEN[kind]}>
        {children}
      </Squircle>
      <span className="dm-ttile__caption">
        <span className="dm-ttile__skel" style={{ width: post ? 69 : 105 }} />
        <span className="dm-ttile__skel dm-ttile__skel--soft" style={{ width: post ? 46 : 70 }} />
      </span>
      {loading}
    </Squircle>
  )
}

/**
 * A square template tile (Figma v8 310:613, James 2026-11-26): #1C1917, 14 px corners, and inside a flat screen at the picked
 * size with the template drawn live in it (cut to fill the screen). Blank canvas is a dashed outline of the shape with a round +.
 * `scale` draws it smaller (the New scene window's 136 tiles). `state`: hover shows the purple edge (and `overlay`, the start
 * screen's "Use template"); picked shows the New scene window's chosen edge.
 */
export function TemplateTile({
  size,
  scene,
  images,
  version,
  playing,
  scale = 1,
  state = 'idle',
  overlay,
  tone = 'solid',
  still,
  bare = false,
}: {
  size: { width: number; height: number }
  scene: Scene | null
  images: ImageStore
  version: number
  playing: boolean
  scale?: number
  state?: 'idle' | 'hover' | 'picked'
  overlay?: ReactNode
  tone?: 'solid' | 'glass'
  /** The Figma picture for a resting Reel tile (Figma 400:12557 and the others: the motion trail and the shadows). */
  still?: string
  /** The scene alone at its own shape, with no phone or post around it (the start screen's Your projects). */
  bare?: boolean
}) {
  const kind = mockupFor(size)
  // the templates' own fonts (the serif headlines), loaded once for every tile
  useSceneFonts(previewFonts, scene ?? EMPTY_SCENE)
  const fontVersion = useFontVersion(previewFonts)
  // Drawn only once its pictures and fonts are in (James, 2 Dec: no grey boxes and stand-in letters while they load); it
  // fades in then. A picture or font that never comes is waited for at most READY_WAIT_MS.
  const ready = useTileReady(scene, images, version, fontVersion)
  const outline = blankOutline(size, kind)
  const screen = SCREEN[kind]
  const showStill = Boolean(still) && !playing && kind === 'reel'
  const ring = tone === 'glass' ? GLASS_RING : SOLID_RING
  return (
    <span className={`dm-ttile dm-ttile--${tone} dm-ttile--${state}`} style={scale === 1 ? undefined : { zoom: scale }} data-mockup={scene ? (bare ? 'bare' : kind) : 'blank'}>
      {/* the soft ring outside the tile, on the same smoothed outline */}
      <svg className="dm-ttile__ring" aria-hidden="true" width={TILE + ring.spread * 2} height={TILE + ring.spread * 2} style={{ left: -ring.spread, top: -ring.spread }}>
        <path d={ring.d} fillRule="evenodd" />
      </svg>
      <span className="dm-ttile__inner" style={{ clipPath: clipPathOf(TILE_PATH) }}>
        {scene && bare ? (
          <Squircle as="span" className="dm-ttile__bare" radius={10} shadows={MOCKUP_SHADOW} style={bareSize(size)}>
            <ScenePreview scene={scene} {...bareSize(size)} images={images} version={version + fontVersion * 1000} playing={playing} fit="cover" />
            <Loading ready={ready} />
          </Squircle>
        ) : scene ? (
          <Mockup kind={kind} ready={ready || showStill}>
            {showStill ? (
              <img className="dm-ttile__still" src={still} alt="" width={87} height={154} draggable={false} />
            ) : (
              <ScenePreview scene={scene} width={screen.width} height={screen.height} images={images} version={version + fontVersion * 1000} playing={playing} fit="cover" />
            )}
          </Mockup>
        ) : (
          <>
            {/* the outline (Figma 400:12546): a 1.5 px white 35% line inside the box, dashes 5 and gaps 4, 10 px corners */}
            <svg className="dm-ttile__blank" width={outline.width} height={outline.height} viewBox={`0 0 ${outline.width} ${outline.height}`} aria-hidden="true">
              <rect x={0.75} y={0.75} width={outline.width - 1.5} height={outline.height - 1.5} rx={9.25} fill="none" stroke="rgb(255 255 255 / 35%)" strokeWidth={1.5} strokeDasharray="5 4" />
            </svg>
            <span className="dm-ttile__plus" />
          </>
        )}
        {overlay}
        {/* the edge (New scene: white 8%, picked #6B6BF5) drawn inside the outline; CSS sets its colour and width */}
        <svg className="dm-ttile__edge" aria-hidden="true" width={TILE} height={TILE}>
          <path d={TILE_PATH} />
        </svg>
      </span>
    </span>
  )
}

/** The longest a tile waits for its pictures and fonts before it is drawn anyway. */
export const READY_WAIT_MS = 4000

/** True when every picture and font the scene uses is ready to draw (or the wait is over). */
export function tileReady(scene: Scene, images: ImageStore, fonts: { isReady(family: string): boolean }): boolean {
  return imageIdsOf(scene.objects).every((id) => images.has(id)) && fontsInScene(scene).every((f) => f === 'Inter' || fonts.isReady(f))
}

function useTileReady(scene: Scene | null, images: ImageStore, version: number, fontVersion: number): boolean {
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), READY_WAIT_MS)
    return () => clearTimeout(t)
  }, [])
  // version and fontVersion change when a picture or a font arrives: read again then
  void version
  void fontVersion
  return waited || !scene || tileReady(scene, images, previewFonts)
}
