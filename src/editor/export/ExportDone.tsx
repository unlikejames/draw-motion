import { useEffect, useMemo, useRef, useState } from 'react'
// Figma 400:29572: white at 85%, 1.5 px
import closeIcon from '../assets/figma/window-close.svg'
import downloadIcon from '../assets/figma/done-download.svg'
import pauseIcon from '../assets/figma/done-pause.svg'
import playIcon from '../assets/figma/done-play.svg'
import { DistortionWave } from 'distortion-waves'
import type { DistortionWaveHandle } from 'distortion-waves'
import { WAVE_PALETTE, devWaveScrub } from '../canvas/SceneWave'
import { clock, fileSizeText, lengthText, previewSize } from './doneInfo'
import type { ExportPlan } from '../../export/types'
import type { ImageStore } from '../../render/imageStore'
import type { Scene } from '../../render/scene'
import { ScenePreview } from '../ScenePreview'
import type { Rendered } from './exportJob'

/** While the video renders (Figma 540:11616): the scene, dimmed, with how far it has got. */
export interface Rendering {
  done: number
  total: number
  scene: Scene
  /** What the file will be (the rows that are known before it is made). */
  plan: Pick<ExportPlan, 'width' | 'height' | 'fps' | 'durationMs' | 'loops'>
  images: ImageStore
  onCancel: () => void
}

export interface DoneProps {
  files: readonly Rendered[]
  /** Set while the video is still being made; the same window then lands as the done window (James, 2 Dec: option A). */
  rendering?: Rendering
  kind: 'MP4' | 'GIF'
  /** The window's big title: the project's name (the exported scene's own name), or "Your video". */
  title: string
  /** "Scene 2" (no longer shown since 28 Nov; kept for the video's spoken name). */
  sceneLabel?: string
  /** Whether the scene loops (the Length row). */
  loops: boolean
  /** Words about fonts that could not load, if any. */
  note?: string | null
  onDownload: () => void
  onClose: () => void
}

/**
 * The Export window when the video is made (Figma "Apple look" 13, window 400:29519): on the left the exported video itself,
 * playing on a loop at its real shape, with pause and play, a thin progress bar and "0:01 / 0:03" on a soft dark gradient;
 * on the right the name, the spec sheet from the real file and Download. "Scene N · fresh out of the cauldron." and the
 * "Ready for" tags were taken out (James, 28 Nov). The x closes it and goes back to editing.
 */
/** The scene being made, dimmed: what the wave passes over while it renders. */
function brew(rendering: Rendering, box: { width: number; height: number }, lit = false) {
  // the side the wave reveals is a little brighter, so each pass reads as light sweeping down the video
  return (
    <div className="dm-done__brew" style={{ width: box.width, height: box.height }}>
      <ScenePreview scene={rendering.scene} width={box.width} height={box.height} images={rendering.images} playing={false} fit="cover" />
      <div className={lit ? 'dm-done__dim dm-done__dim--lit' : 'dm-done__dim'} />
    </div>
  )
}

export function ExportDone({ files, rendering, kind, title, loops, note, onDownload, onClose }: DoneProps) {
  const first = files[0]
  const lastPlan = useRef(rendering?.plan)
  if (rendering) lastPlan.current = rendering.plan
  const plan = first?.plan ?? rendering?.plan ?? lastPlan.current
  const url = useMemo(() => (first && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(first.blob) : ''), [first])
  useEffect(() => () => {
    if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url)
  }, [url])
  const video = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(true)
  const [time, setTime] = useState({ now: 0, total: (plan?.durationMs ?? 0) / 1000 })
  // the wave from top to bottom (effect 3) runs again and again over the brewing video while the percent counts, so the
  // wait builds up to the result (James, 2 Dec); it stops when the video is ready
  // when the file is ready mid-pass, the brewing view stays (at 100%) until that pass ends, so the video arrives as the
  // wave clears instead of cutting it off
  const wave = useRef<DistortionWaveHandle>(null)
  const last = useRef<Rendering | undefined>(rendering)
  if (rendering) last.current = rendering
  const [finishing, setFinishing] = useState(false)
  const wasRendering = useRef(Boolean(rendering))
  useEffect(() => {
    const running = (wave.current?.controller as { debug?: { running?: boolean } } | null | undefined)?.debug?.running === true
    if (wasRendering.current && !rendering && running) setFinishing(true)
    wasRendering.current = Boolean(rendering)
  }, [rendering])
  // never longer than one pass, whatever happens to the wave
  useEffect(() => {
    if (!finishing) return
    const id = setTimeout(() => setFinishing(false), 3500)
    return () => clearTimeout(id)
  }, [finishing])
  const showing = rendering ?? (finishing ? last.current : undefined)
  const [pass, setPass] = useState(0)
  const held = devWaveScrub(undefined, 'donewave')
  // played on the next frame: started in the same commit as its mount, the wave does not run (seen in Chrome, 2 Dec)
  useEffect(() => {
    if (!rendering) return
    const id = requestAnimationFrame(() => wave.current?.play())
    return () => cancelAnimationFrame(id)
  }, [rendering ? 1 : 0, pass])
  const passEnded = () => (rendering ? setPass((n) => n + 1) : setFinishing(false))

  const toggle = () => {
    const v = video.current
    if (playing) v?.pause()
    else void v?.play()?.catch(() => undefined)
    setPlaying(!playing)
  }

  const box = plan ? previewSize(plan.width, plan.height) : previewSize(1080, 1920)
  const played = time.total > 0 ? Math.min(1, time.now / time.total) : 0
  // the name shows once, as the title (no file name row); the file size only once there is a file (James, 2 Dec)
  const rows: [string, string][] = plan
    ? [
        ['Size', `${plan.width} × ${plan.height}`],
        ['Length', lengthText(plan, loops)],
        ['Frame rate', `${plan.fps} fps`],
        ...(first && !showing ? ([['File size', fileSizeText(files.reduce((n, f) => n + f.blob.size, 0))]] as [string, string][]) : []),
      ]
    : []
  const share = rendering ? (rendering.total ? rendering.done / rendering.total : 0) : showing ? 1 : 0

  return (
    <div className="dm-done">
      <div className="dm-done__stage">
      <div className="dm-done__video" style={{ width: box.width, height: box.height }}>
        {showing ? (
          <>
            {typeof ResizeObserver !== 'undefined' ? (
              // the wave from top to bottom (effect 3) passes over the brewing video again and again while it renders
              <DistortionWave
                className="dm-done__wave"
                data-testid="done-wave"
                aria-hidden="true"
                type="vertical"
                palette={WAVE_PALETTE}
                ref={wave}
                reducedMotion="system"
                scrub={held}
                revealedContent={brew(showing, box, true)}
                onFinish={passEnded}
                waveStyle={{ anticipation: 0.3, travel: 1.8, rimFade: 1.6 }}
                style={{ width: box.width, height: box.height }}
              >
                {brew(showing, box)}
              </DistortionWave>
            ) : (
              brew(showing, box)
            )}
            <div className="dm-done__making" role="status">
              <span className="dm-done__percent">{Math.round(share * 100)}%</span>
              <span className="dm-done__bar" role="progressbar" aria-label="Export progress" aria-valuemin={0} aria-valuemax={showing.total || 1} aria-valuenow={rendering ? showing.done : showing.total || 1}>
                <span style={{ width: `${share * 100}%` }} />
              </span>
            </div>
          </>
        ) : kind === 'MP4' ? (
          <video
            ref={video}
            className="dm-done__media"
            src={url}
            autoPlay
            loop
            muted
            playsInline
            aria-label={`Your video, ${title}`}
            onTimeUpdate={(e) => setTime({ now: e.currentTarget.currentTime, total: e.currentTarget.duration || time.total })}
          />
        ) : (
          <img className="dm-done__media" src={url} alt={`Your GIF, ${title}`} />
        )}
        {kind === 'MP4' && !showing ? (
          <div className="dm-done__controls">
            <button type="button" className="dm-done__play" aria-label={playing ? 'Pause the video' : 'Play the video'} onClick={toggle}>
              <img src={playing ? pauseIcon : playIcon} alt="" width={28} height={28} />
            </button>
            <span className="dm-done__track" aria-hidden="true">
              <span className="dm-done__progress" style={{ width: `${played * 100}%` }} />
            </span>
            <span className="dm-done__time">
              {clock(time.now)} / {clock(time.total)}
            </span>
          </div>
        ) : null}
      </div>
      </div>
      <div className="dm-done__details">
        <div className="dm-done__content">
          <h2 id="dm-export-title" className="dm-done__title" title={title}>
            {title}
          </h2>
          <dl className="dm-done__sheet">
            {rows.map(([label, value]) => (
              <div key={label} className="dm-done__row">
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {note ? <p className="dm-exportwin__note">{note}</p> : null}
        </div>
        {rendering ? (
          <button type="button" className="dm-pill dm-done__download dm-done__cancel" onClick={rendering.onCancel}>
            <span className="dm-pill__label">Cancel export</span>
          </button>
        ) : (
          <button type="button" className="dm-pill dm-done__download" onClick={onDownload}>
            <img className="dm-pill__icon" src={downloadIcon} alt="" width={16} height={16} />
            <span className="dm-pill__label">{files.length > 1 ? `Download ${files.length} ${kind}s` : `Download ${kind}`}</span>
          </button>
        )}
      </div>
      <button type="button" className="dm-done__close" aria-label="Close" onClick={onClose}>
        <img src={closeIcon} alt="" width={12} height={12} />
      </button>
    </div>
  )
}
