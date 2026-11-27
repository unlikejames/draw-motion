import { useEffect, useMemo, useRef, useState } from 'react'
import closeIcon from '../assets/figma/done-close.svg'
import downloadIcon from '../assets/figma/done-download.svg'
import pauseIcon from '../assets/figma/done-pause.svg'
import playIcon from '../assets/figma/done-play.svg'
import { clock, fileSizeText, lengthText, previewSize, readyFor } from './doneInfo'
import type { Rendered } from './exportJob'

export interface DoneProps {
  files: readonly Rendered[]
  kind: 'MP4' | 'GIF'
  /** The window's big title: the project's name (the exported scene's own name), or "Your video". */
  title: string
  /** "Scene 2". */
  sceneLabel: string
  /** Whether the scene loops (the Length row). */
  loops: boolean
  /** Words about fonts that could not load, if any. */
  note?: string | null
  onDownload: () => void
  onClose: () => void
}

/**
 * The Export window when the video is made (James, 27 Nov; Figma "09e Export -- done v3", window 363:9392): on the left the
 * exported video itself, playing on a loop at its real shape, with pause and play, a thin progress bar and "0:01 / 0:03"
 * on a soft dark gradient; on the right the name, "Scene N · fresh out of the cauldron.", the spec sheet from the real
 * file, "Ready for" tags and Download. The x closes it and goes back to editing.
 */
export function ExportDone({ files, kind, title, sceneLabel, loops, note, onDownload, onClose }: DoneProps) {
  const first = files[0]
  const plan = first?.plan
  const url = useMemo(() => (first && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(first.blob) : ''), [first])
  useEffect(() => () => {
    if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url)
  }, [url])
  const video = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(true)
  const [time, setTime] = useState({ now: 0, total: (plan?.durationMs ?? 0) / 1000 })

  const toggle = () => {
    const v = video.current
    if (playing) v?.pause()
    else void v?.play()?.catch(() => undefined)
    setPlaying(!playing)
  }

  const box = plan ? previewSize(plan.width, plan.height) : previewSize(1080, 1920)
  const tags = plan ? readyFor(plan.width, plan.height) : []
  const share = time.total > 0 ? Math.min(1, time.now / time.total) : 0
  const rows: [string, string][] = first
    ? [
        ['File', files.length > 1 ? `${first.fileName} + ${files.length - 1} more` : first.fileName],
        ['Size', plan ? `${plan.width} × ${plan.height}` : '–'],
        ['Length', plan ? lengthText(plan, loops) : '–'],
        ['Frame rate', plan ? `${plan.fps} fps` : '–'],
        ['File size', fileSizeText(files.reduce((n, f) => n + f.blob.size, 0))],
      ]
    : []

  return (
    <div className="dm-done">
      <div className="dm-done__stage">
      <div className="dm-done__video" style={{ width: box.width, height: box.height }}>
        {kind === 'MP4' ? (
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
        {kind === 'MP4' ? (
          <div className="dm-done__controls">
            <button type="button" className="dm-done__play" aria-label={playing ? 'Pause the video' : 'Play the video'} onClick={toggle}>
              <img src={playing ? pauseIcon : playIcon} alt="" width={28} height={28} />
            </button>
            <span className="dm-done__track" aria-hidden="true">
              <span className="dm-done__progress" style={{ width: `${share * 100}%` }} />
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
          <div className="dm-done__titles">
            <h2 id="dm-export-title" className="dm-done__title">
              {title}
            </h2>
            <p className="dm-done__sub">{sceneLabel} · fresh out of the cauldron.</p>
          </div>
          <dl className="dm-done__sheet">
            {rows.map(([label, value]) => (
              <div key={label} className="dm-done__row">
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {tags.length ? (
            <div className="dm-done__ready">
              <span>Ready for</span>
              {tags.map((t) => (
                <span key={t} className="dm-done__tag">
                  {t}
                </span>
              ))}
            </div>
          ) : null}
          {note ? <p className="dm-exportwin__note">{note}</p> : null}
        </div>
        <button type="button" className="dm-done__download" onClick={onDownload}>
          <img src={downloadIcon} alt="" width={16} height={16} />
          {files.length > 1 ? `Download ${files.length} ${kind}s` : `Download ${kind}`}
        </button>
      </div>
      <button type="button" className="dm-done__close" aria-label="Close" onClick={onClose}>
        <img src={closeIcon} alt="" width={12} height={12} />
      </button>
    </div>
  )
}
