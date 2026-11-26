import { useEffect, useMemo, useState } from 'react'
import graveyard from '../../editor/assets/graveyard.svg'
import { NightSky } from '../../editor/sky/NightSky'
import { ImageStore } from '../../render/imageStore'
import { FORMAT_SIZES } from '../../render/scene'
import type { FormatId, Scene } from '../../render/scene'
import { MAX_SCENE_SIDE, MIN_SCENE_SIDE, clampSceneSide } from '../../store/documentEdits'
import { TEMPLATES, buildTemplate } from '../../templates/templates'
import type { TemplateId } from '../../templates/templates'
import logo from './assets/logo.svg'
import web from './assets/web-v8.svg'
import { ContinueCard } from './ContinueCard'
import { projectImageIds } from '../../store/projectStorage'
import type { SavedProject } from '../../store/projectStorage'
import { TemplateCard } from './TemplateCard'
import { loadTemplateImages } from '../../editor/templateImages'

export type FormatChoice = FormatId | 'custom'

/** The size cards (Figma v8 "Size picker" 310:786), in order: name, shape and what it is for. Then "+ Custom size". */
export const SIZE_CARDS: readonly { id: FormatId; name: string; ratio: string; use: string }[] = [
  { id: 'reel', name: 'Reel', ratio: '9:16', use: 'TikTok, Reels, Status' },
  { id: 'post', name: 'Post', ratio: '4:5', use: 'IG & Facebook feed' },
  { id: 'wide', name: 'Wide', ratio: '16:9', use: 'YouTube & websites' },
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
export function StartScreen({ onOpen, images: given, saved, onContinue, now = Date.now, initialFormat = 'reel' }: { onOpen: (opened: Opened) => void; images?: ImageStore; saved?: { project: SavedProject; images: ImageStore } | null; onContinue?: () => void; now?: () => number; initialFormat?: FormatChoice }) {
  const [format, setFormat] = useState<FormatChoice>(initialFormat)
  const [custom, setCustom] = useState({ width: 1080, height: 1920 })
  const images = useMemo(() => given ?? new ImageStore(), [given])
  const [imageVersion, setImageVersion] = useState(0)
  const [openedAt] = useState(now)

  useEffect(() => {
    let alive = true
    const savedIds = saved ? projectImageIds(saved.project) : []
    const loads = [loadTemplateImages(images)]
    if (saved && savedIds.length) loads.push(loadTemplateImages(saved.images, savedIds))
    void Promise.all(loads).then(() => alive && setImageVersion((v) => v + 1))
    return () => {
      alive = false
    }
  }, [images, saved])

  const size = format === 'custom' ? custom : format
  const open = (id: TemplateId) => onOpen({ template: id, scene: buildTemplate(id, size) })

  return (
    <main className="dm-start" aria-label="Start">
      {/* a few shooting stars at a time, behind the banner and the cards; none with reduced motion */}
      <NightSky shower />
      <img className="dm-graveyard dm-start__graveyard" src={graveyard} alt="" aria-hidden="true" />
      <header className="dm-start__top">
        <img className="dm-start__logo" src={logo} alt="Draw Motion" width={171} height={51} />
      </header>
      <section className="dm-start__band" aria-labelledby="dm-start-title">
        <img className="dm-start__web dm-start__web--left" src={web} alt="" aria-hidden="true" />
        <img className="dm-start__web dm-start__web--right" src={web} alt="" aria-hidden="true" />
        <h1 id="dm-start-title" className="dm-start__title">
          What are you making today?
        </h1>
        <div className="dm-start__sizes" role="radiogroup" aria-label="Format">
          {SIZE_CARDS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={format === f.id}
              aria-label={`${f.name} ${f.ratio}, ${f.use}`}
              className={format === f.id ? 'dm-start__size dm-start__size--on' : 'dm-start__size'}
              onClick={() => setFormat(f.id)}
            >
              <span className="dm-start__sizebox" aria-hidden="true">
                <span className={`dm-start__shape dm-start__shape--${f.id}`} />
              </span>
              <span className="dm-start__sizetext">
                <span className="dm-start__sizename">
                  <strong>{f.name}</strong> <span>{f.ratio}</span>
                </span>
                <span className="dm-start__sizeuse">{f.use}</span>
              </span>
            </button>
          ))}
          {format === 'custom' ? (
            <div className="dm-start__size dm-start__size--on dm-start__custom" role="radio" aria-checked="true" aria-label="Custom size" tabIndex={-1}>
              <CustomSide label="Width" value={custom.width} onChange={(width) => setCustom((c) => ({ ...c, width }))} />
              <span aria-hidden="true">×</span>
              <CustomSide label="Height" value={custom.height} onChange={(height) => setCustom((c) => ({ ...c, height }))} />
              <span className="dm-start__px">px</span>
            </div>
          ) : (
            <button type="button" role="radio" aria-checked="false" aria-label="Custom size" className="dm-start__customsize" onClick={() => setFormat('custom')}>
              +&nbsp;&nbsp;Custom size
            </button>
          )}
        </div>
      </section>
      <div className="dm-start__main">
      {saved && onContinue ? <ContinueCard project={saved.project} images={saved.images} imageVersion={imageVersion} now={openedAt} onContinue={onContinue} /> : null}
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
      </div>
    </main>
  )
}

/** The size a format choice stands for (Custom: what was typed). */
export function sizeOf(format: FormatChoice, custom: { width: number; height: number }): { width: number; height: number } {
  return format === 'custom' ? custom : FORMAT_SIZES[format]
}
