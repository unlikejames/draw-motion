import { useEffect, useMemo, useState } from 'react'
import graveyard from '../../editor/assets/graveyard.svg'
import { NightSky } from '../../editor/sky/NightSky'
import { ImageStore } from '../../render/imageStore'
import { FORMAT_SIZES } from '../../render/scene'
import type { FormatId, Scene } from '../../render/scene'
import { MAX_SCENE_SIDE, MIN_SCENE_SIDE, clampSceneSide } from '../../store/documentEdits'
import { TEMPLATES, buildTemplate } from '../../templates/templates'
import type { TemplateId } from '../../templates/templates'
import logoMark from './assets/logo-mark.svg'
import webLeft from './assets/web-top-left.svg'
import webRight from './assets/web-top-right.svg'
import { TemplateCard } from './TemplateCard'
import { loadTemplateImages } from '../../editor/templateImages'

export type FormatChoice = FormatId | 'custom'

/** The format choice (Figma "Format segmented" 79:7586), in order, with the little shape before each name. */
export const FORMATS: readonly { id: FormatChoice; label: string }[] = [
  { id: 'reel', label: 'Reel 9:16' },
  { id: 'post', label: 'Post 4:5' },
  { id: 'wide', label: 'Wide 16:9' },
  { id: 'custom', label: 'Custom' },
]

/** What the start screen hands the app when a template is opened. */
export interface Opened {
  template: TemplateId
  scene: Scene
}

/** A custom side typed in: 16-4096 (R1.4), or the last good value. */
function CustomSide({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (raw: string) => {
    setDraft(null)
    const n = clampSceneSide(Number(raw.trim()))
    if (raw.trim() !== '' && n !== null) onChange(n)
  }
  return (
    <label className="dm-start__side">
      <span>{label}</span>
      <input
        inputMode="numeric"
        aria-label={`Custom ${label.toLowerCase()} in pixels, ${MIN_SCENE_SIDE} to ${MAX_SCENE_SIDE}`}
        value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit(e.currentTarget.value)
        }}
      />
    </label>
  )
}

/**
 * The start screen (Figma 00 "Start screen v3" 78:598): the Draw Motion logo, the banner "What are you making today?" with the
 * format choice, and "Start with a template" with the five cards. A card opens the editor with that template in the chosen
 * format (R1). Halloween touches: the night sky, the two spider webs and the graveyard.
 */
export function StartScreen({ onOpen, images: given }: { onOpen: (opened: Opened) => void; images?: ImageStore }) {
  const [format, setFormat] = useState<FormatChoice>('reel')
  const [custom, setCustom] = useState({ width: 1080, height: 1920 })
  const images = useMemo(() => given ?? new ImageStore(), [given])
  const [imageVersion, setImageVersion] = useState(0)

  useEffect(() => {
    let alive = true
    void loadTemplateImages(images).then(() => alive && setImageVersion((v) => v + 1))
    return () => {
      alive = false
    }
  }, [images])

  const size = format === 'custom' ? custom : format
  const open = (id: TemplateId) => onOpen({ template: id, scene: buildTemplate(id, size) })

  return (
    <main className="dm-start" aria-label="Start">
      <NightSky />
      <img className="dm-graveyard dm-start__graveyard" src={graveyard} alt="" aria-hidden="true" />
      <header className="dm-start__top">
        <img src={logoMark} alt="" width={32} height={32} />
        <span className="dm-start__brand">Draw Motion</span>
      </header>
      <section className="dm-start__band" aria-labelledby="dm-start-title">
        <img className="dm-start__web dm-start__web--left" src={webLeft} alt="" aria-hidden="true" />
        <img className="dm-start__web dm-start__web--right" src={webRight} alt="" aria-hidden="true" />
        <h1 id="dm-start-title" className="dm-start__title">
          What are you making today?
        </h1>
        <div className="dm-start__toolbar">
          <div className="dm-start__formats" role="radiogroup" aria-label="Format">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={format === f.id}
                className={format === f.id ? 'dm-start__format dm-start__format--on' : 'dm-start__format'}
                onClick={() => setFormat(f.id)}
              >
                {f.id === 'custom' ? <span aria-hidden="true">+</span> : <span className={`dm-start__shape dm-start__shape--${f.id}`} aria-hidden="true" />}
                {f.label}
              </button>
            ))}
          </div>
          {format === 'custom' ? (
            <div className="dm-start__custom">
              <CustomSide label="Width" value={custom.width} onChange={(width) => setCustom((c) => ({ ...c, width }))} />
              <span aria-hidden="true">×</span>
              <CustomSide label="Height" value={custom.height} onChange={(height) => setCustom((c) => ({ ...c, height }))} />
              <span className="dm-start__px">px</span>
            </div>
          ) : null}
        </div>
      </section>
      <section className="dm-start__templates" aria-labelledby="dm-start-templates">
        <h2 id="dm-start-templates" className="dm-start__heading">
          Start with a template
        </h2>
        <ul className="dm-start__cards">
          {TEMPLATES.map((t) => (
            <TemplateCard key={t.id} info={t} size={size} images={images} imageVersion={imageVersion} onOpen={() => open(t.id)} />
          ))}
        </ul>
      </section>
    </main>
  )
}

/** The size a format choice stands for (Custom: what was typed). */
export function sizeOf(format: FormatChoice, custom: { width: number; height: number }): { width: number; height: number } {
  return format === 'custom' ? custom : FORMAT_SIZES[format]
}
