import { GIF_CAP_NOTE } from '../../export/gif'
import type { ExportSupport } from '../../export/support'
import type { Fps } from '../../export/types'
import { Button, Select } from '../../ui'
import type { ExportKind, ExportUiState } from './exportController'
import { MAX_DEV_LOOPS } from './devStore'

// TEMPORARY: the export part of the dev test page.

const FPS_OPTIONS: { value: Fps; label: string }[] = [
  { value: 30, label: '30 frames per second' },
  { value: 60, label: '60 frames per second' },
]

const LOOP_OPTIONS = Array.from({ length: MAX_DEV_LOOPS }, (_, k) => ({
  value: k + 1,
  label: k === 0 ? '1 loop' : `${k + 1} loops`,
}))

export interface ExportPanelProps {
  /** Null while the page is still checking what this browser can do. */
  support: ExportSupport | null
  state: ExportUiState
  fps: Fps
  loops: number
  onFps: (fps: Fps) => void
  onLoops: (loops: number) => void
  onExport: (kind: ExportKind) => void
  onCancel: () => void
}

export function ExportPanel({ support, state, fps, loops, onFps, onLoops, onExport, onCancel }: ExportPanelProps) {
  const running = state.phase === 'running'
  const gifOnly = support?.kind === 'gif-only' || state.phase === 'unavailable'
  const mp4Failed = state.phase === 'error' && state.kind === 'mp4'
  const showGifButton = gifOnly || mp4Failed
  const gifMessage = support?.kind === 'gif-only' ? support.message : state.phase === 'unavailable' ? state.message : null

  return (
    <section className="dev-export" aria-label="Export">
      <h2>Export</h2>
      <Select label="Frame rate" value={fps} options={FPS_OPTIONS} onChange={onFps} />
      <Select label="Length" value={loops} options={LOOP_OPTIONS} onChange={onLoops} />

      {gifMessage && <p role="status" className="dev-note">{gifMessage}</p>}

      {running ? (
        <div className="dev-progress">
          <progress max={Math.max(state.total, 1)} value={state.frame} aria-label="Export progress" />
          <p role="status">{state.total > 0 ? `Frame ${state.frame} of ${state.total}` : 'Getting ready...'}</p>
          {state.kind === 'gif' && <p className="dev-muted">{GIF_CAP_NOTE}</p>}
          <Button variant="danger" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className="dev-export-buttons">
          {!gifOnly && (
            <Button variant="primary" onClick={() => onExport('mp4')}>
              Export MP4
            </Button>
          )}
          {showGifButton && (
            <Button variant={gifOnly ? 'primary' : 'secondary'} onClick={() => onExport('gif')}>
              Export GIF
            </Button>
          )}
        </div>
      )}

      {showGifButton && !running && <p className="dev-muted">{GIF_CAP_NOTE}</p>}
      {state.phase === 'done' && <p role="status">Done. Saved {state.fileName}.</p>}
      {state.phase === 'cancelled' && <p role="status">Export cancelled. No file was made.</p>}
      {state.phase === 'error' && (
        <p role="alert" className="dev-error">
          The export did not work: {state.message}
        </p>
      )}
    </section>
  )
}
