import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Squircle } from '../../ui/Squircle'
import { saveBlob } from '../../export/download'
import { MP4_MISSING_MESSAGE } from '../../export/support'
import type { Fps } from '../../export/types'
import { withoutHidden } from '../../render/scene'
import { useEditorStoreApi } from '../../store/StoreContext'
import { sceneDisplayName } from '../../store/editorStore'
import { templateImageIds } from '../../templates/templates'
import closeIcon from '../assets/figma/window-close.svg'
import { ExportDone } from './ExportDone'
import { ExportPreview } from './ExportPreview'
import { useFontLibrary } from '../fonts/FontContext'
import { waitForFonts } from '../fonts/fonts'
import { useImageLibrary, useLibraryVersion } from '../imageLibrary'
import { loadTemplateImages } from '../templateImages'
import { expectedBytes, planFor, runExportJob, sizeLabel } from './exportJob'
import type { ExportDeps, ExportFormat, ExportScene, ExportSettings, Quality, Rendered } from './exportJob'
import { realDeps } from './exportJob'

type View =
  | { kind: 'settings' }
  | { kind: 'rendering'; done: number; total: number; startedAt: number; now: number }
  | { kind: 'done'; files: Rendered[] }
  | { kind: 'error'; message: string }

/**
 * One row of the spec sheet with a two-choice switch as its value (James, 3 Dec: his window, with my switch in place of the
 * pop-up menus): the label on the left, the switch on the right. Track #1C1917, 2 px in, 9 px corners; each choice 76 x 28,
 * 7 px corners; the chosen one #57534E with a soft shadow, Semi Bold 13 white; the other Medium 13 #A8A29E.
 */
function SwitchRow<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly { id: T; text: string; disabled?: boolean }[]; onChange: (v: T) => void }) {
  const id = `dm-export-${label.toLowerCase().replace(/\s+/g, '-')}`
  return (
    <div className="dm-done__row">
      <dt id={id}>{label}</dt>
      <dd>
        <div className="dm-exportwin__seg" role="radiogroup" aria-labelledby={id}>
          {options.map((o) => (
            <button
              key={String(o.id)}
              type="button"
              role="radio"
              aria-checked={value === o.id}
              disabled={o.disabled}
              className={value === o.id ? 'dm-exportwin__opt dm-exportwin__opt--on' : 'dm-exportwin__opt'}
              onClick={() => onChange(o.id)}
            >
              {o.text}
            </button>
          ))}
        </div>
      </dd>
    </div>
  )
}

/**
 * The Export window (Figma 09 89:2443, 09b 89:3962, 09c 89:5450): settings, rendering with the cauldron, then done with
 * Download (R9). It exports the scenes ticked in the Export popover (R17.4), each to its own file. Fonts used in them are
 * loaded first; any that cannot load are named (R5.10). The x or Escape closes it; keyboard focus stays inside (R9.6).
 */
export function ExportWindow({ sceneIds, onClose, deps = realDeps, save = saveBlob }: { sceneIds: readonly string[]; onClose: () => void; deps?: ExportDeps; save?: (blob: Blob, name: string) => void }) {
  const store = useEditorStoreApi()
  const library = useImageLibrary()
  const fonts = useFontLibrary()
  const scenes = useMemo<ExportScene[]>(() => {
    const st = store.getState()
    const hidden = (id: string) => (id === st.currentSceneId ? st.hiddenPathIds : st.scenes.find((s) => s.id === id)?.hiddenPathIds)
    // the same name the scene shows everywhere: the window's title and the file names (sceneDisplayName)
    return st
      .projectScenes()
      .map((s, i) => ({ id: s.id, name: sceneDisplayName(s.name, i), scene: withoutHidden(s.scene, hidden(s.id)) }))
      .filter((s) => sceneIds.includes(s.id))
  }, [store, sceneIds])
  const first = scenes[0]
  const [settings, setSettings] = useState<ExportSettings>({ format: 'mp4', fps: 30, quality: 'high' })
  const [mp4Message, setMp4Message] = useState<string | null>(null)
  const [view, setView] = useState<View>({ kind: 'settings' })
  const [fellBack, setFellBack] = useState<string[]>([])
  const abort = useRef<AbortController | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const libraryVersion = useLibraryVersion(library)
  // the preview draws again once the scene's fonts and template pictures are in
  const [previewReady, setPreviewReady] = useState(0)
  useEffect(() => {
    let alive = true
    const all = scenes.map((s) => s.scene)
    void Promise.all([waitForFonts(fonts, all), loadTemplateImages(library.store, [...new Set(all.flatMap(templateImageIds))])])
      .then(() => alive && setPreviewReady((n) => n + 1))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [scenes, fonts, library])

  // MP4 needs a browser that can make one (R9.2); otherwise GIF is chosen and the window says why
  useEffect(() => {
    if (!first) return
    let alive = true
    const plan = planFor(first.scene, settings)
    deps
      .detect(plan.width, plan.height, settings.fps)
      .then((s) => {
        if (!alive) return
        if (s.kind === 'mp4') setMp4Message(null)
        else {
          setMp4Message(s.message)
          setSettings((x) => ({ ...x, format: 'gif' }))
        }
      })
      .catch(() => alive && setMp4Message(MP4_MISSING_MESSAGE))
    return () => {
      alive = false
    }
  }, [first, settings.fps, deps])

  useEffect(() => {
    // Focus the window itself, so no ring shows until someone presses Tab
    box.current?.focus()
    return () => abort.current?.abort()
  }, [])

  const close = () => {
    abort.current?.abort()
    onClose()
  }

  const start = async () => {
    const controller = new AbortController()
    abort.current = controller
    const t0 = deps.now()
    setView({ kind: 'rendering', done: 0, total: 0, startedAt: t0, now: t0 })
    const all = scenes.map((s) => s.scene)
    const [missing] = await Promise.all([waitForFonts(fonts, all), loadTemplateImages(library.store, [...new Set(all.flatMap(templateImageIds))])])
    setFellBack(missing)
    if (controller.signal.aborted) return
    const result = await runExportJob(scenes, settings, library.store, controller.signal, (done, total) => setView({ kind: 'rendering', done, total, startedAt: t0, now: deps.now() }), deps)
    if (controller.signal.aborted || result.status === 'cancelled') {
      setView({ kind: 'settings' })
      return
    }
    if (result.status === 'done') setView({ kind: 'done', files: result.files })
    else if (result.status === 'unavailable') {
      setMp4Message(result.message)
      setSettings((x) => ({ ...x, format: 'gif' }))
      setView({ kind: 'settings' })
    } else setView({ kind: 'error', message: result.message })
  }

  const cancel = () => {
    abort.current?.abort()
    setView({ kind: 'settings' })
  }

  // Escape closes; Tab stays inside the window
  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
      return
    }
    if (e.key !== 'Tab' || !box.current) return
    const items = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled)')]
    const firstItem = items[0]
    const lastItem = items[items.length - 1]
    if (!firstItem || !lastItem) return
    if (e.shiftKey && (document.activeElement === firstItem || document.activeElement === box.current)) {
      e.preventDefault()
      lastItem.focus()
    } else if (!e.shiftKey && document.activeElement === lastItem) {
      e.preventDefault()
      firstItem.focus()
    }
  }

  const kind = settings.format === 'mp4' ? 'MP4' : 'GIF'
  const title = scenes.length === 1 && first ? `Export ${first.name}` : `Export ${scenes.length} scenes`
  // James's window (602:5624) titles it with the scene's own name, like the done window
  const name = scenes.length === 1 && first ? first.name : `${scenes.length} scenes`
  const sizes = [...new Set(scenes.map((s) => `${s.scene.width} × ${s.scene.height}`))]
  const fallbackNote = fellBack.length ? `${fellBack.join(', ')} could not load, so ${fellBack.length === 1 ? 'it was' : 'they were'} drawn in Inter.` : null

  const root = (typeof document !== 'undefined' && document.querySelector('.dm-editor')) || document.body
  // the done window (v3, Figma 363:9392) has its own layout, with no header: the x sits in its top-right corner
  // rendering and done share one window (Figma 540:11616 to 540:11736, James 2 Dec): the scene brews in place, then the
  // finished video lands in the same spot with the wave
  if (view.kind === 'done' || (view.kind === 'rendering' && first)) {
    const all = store.getState().projectScenes()
    const place = first ? all.findIndex((s) => s.id === first.id) : -1
    const number = `Scene ${place + 1}`
    const own = first && first.name !== number ? first.name : 'Your video'
    return createPortal(
      <div className="dm-dim dm-dim--scrim" onKeyDown={onKey}>
        <Squircle className="dm-exportwin dm-exportwin--done dm-window" ref={box} shadows="css" tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="dm-export-title">
          <ExportDone
            files={view.kind === 'done' ? view.files : []}
            rendering={
              view.kind === 'rendering' && first
                ? {
                    done: view.done,
                    total: view.total,
                    scene: first.scene,
                    plan: { ...planFor(first.scene, settings), ...(settings.format === 'gif' ? { fps: Math.min(15, settings.fps) } : {}) },
                    images: library.store,
                    onCancel: cancel,
                  }
                : undefined
            }
            kind={kind}
            title={own}
            sceneLabel={scenes.length > 1 ? `${scenes.length} scenes` : number}
            loops={first ? first.scene.paths.some((p) => p.motion.loop) : false}
            note={fallbackNote}
            onDownload={() => (view.kind === 'done' ? view.files : []).forEach((f) => save(f.blob, f.fileName))}
            onClose={close}
          />
        </Squircle>
      </div>,
      root,
    )
  }
  if (view.kind === 'settings') {
    return createPortal(
      <div className="dm-dim dm-dim--scrim" onKeyDown={onKey}>
        <Squircle className="dm-exportwin dm-exportwin--done dm-exportwin--settings dm-window" ref={box} shadows="css" tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}>
          {/* James's window (Figma 602:5624): the scene playing on the left, the details on the right, the same frame as the done window */}
          <div className="dm-done">
            {first ? (
              <div className="dm-done__stage">
                <ExportPreview scene={first.scene} images={library.store} version={libraryVersion + previewReady} />
              </div>
            ) : null}
            <div className="dm-done__details">
              <div className="dm-done__content">
                <h2 id="dm-export-title" className="dm-done__title" title={name}>
                  {name}
                </h2>
                <dl className="dm-done__sheet">
                  <div className="dm-done__row">
                    <dt>Size</dt>
                    <dd>{sizes.length === 1 ? sizes[0] : 'Each scene its own'}</dd>
                  </div>
                  <SwitchRow<ExportFormat>
                    label="Format"
                    value={settings.format}
                    options={[
                      { id: 'mp4', text: 'MP4 video', disabled: mp4Message !== null },
                      { id: 'gif', text: 'GIF' },
                    ]}
                    onChange={(format) => setSettings((x) => ({ ...x, format }))}
                  />
                  <SwitchRow<Fps>
                    label="Frame rate"
                    value={settings.fps}
                    options={[
                      { id: 30, text: '30 fps' },
                      { id: 60, text: '60 fps' },
                    ]}
                    onChange={(fps) => setSettings((x) => ({ ...x, fps }))}
                  />
                  <SwitchRow<Quality>
                    label="Quality"
                    value={settings.quality}
                    options={[
                      { id: 'standard', text: 'Standard' },
                      { id: 'high', text: 'High' },
                    ]}
                    onChange={(quality) => setSettings((x) => ({ ...x, quality }))}
                  />
                </dl>
                <span className="dm-exportwin__hint">{sizeLabel(expectedBytes(scenes.map((s) => s.scene), settings))}</span>
                {mp4Message ? (
                  <p className="dm-exportwin__note" role="status">
                    {mp4Message}
                  </p>
                ) : null}
              </div>
              <button type="button" className="dm-pill dm-done__download" disabled={scenes.length === 0} onClick={() => void start()}>
                <span className="dm-pill__label">Export {kind}</span>
              </button>
            </div>
            <button type="button" className="dm-done__close" aria-label="Close" onClick={close}>
              <img src={closeIcon} alt="" width={12} height={12} />
            </button>
          </div>
        </Squircle>
      </div>,
      root,
    )
  }
  return createPortal(
    <div className="dm-dim dm-dim--scrim" onKeyDown={onKey}>
      <Squircle className="dm-exportwin dm-window" ref={box} shadows="css" tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="dm-export-title">
        <header className="dm-exportwin__head">
          <h2 id="dm-export-title" className="dm-exportwin__title">
            {title}
          </h2>
          <button type="button" className="dm-exportwin__close" aria-label="Close" onClick={close}>
            ×
          </button>
        </header>
        <div className="dm-newscene__line" aria-hidden="true" />
        {view.kind === 'error' ? (
          <div className="dm-exportwin__body">
            <p className="dm-exportwin__note" role="alert">
              {view.message}
            </p>
            <div className="dm-exportwin__footer">
              <button type="button" className="dm-exportwin__cancel dm-exportwin__cancel--grey" onClick={() => setView({ kind: 'settings' })}>
                Back
              </button>
            </div>
          </div>
        ) : null}
      </Squircle>
    </div>,
    root,
  )
}
