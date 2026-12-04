import { useRef } from 'react'
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react'
import { clock } from './timeReadout'
import { usePlayhead } from '../playhead'

/**
 * The thin line along the top of the active scene (James, 2026-12-04): how far the scene has played. Drag it, or click it,
 * to jump to any moment; playback pauses while you drag. Two small marks show when the selected object appears and leaves.
 * It never changes the scene: times are still set in the object's card.
 */
export function SceneScrub({ style, width, nowOf, lengthMs, marks, onSeek, idle = false }: {
  style: CSSProperties
  /** Its width on screen, in the overlay's own pixels. */
  width: number
  /** Where the scene is, in ms, for the preview's raw time (a looping scene starts again each lap). */
  nowOf: (playhead: number) => number
  lengthMs: number
  /** The selected object's on-screen start and end, in ms. Absent: no marks. */
  marks?: { start: number; end: number }
  onSeek: (ms: number) => void
  /** Nothing moves yet (a blank scene): the line shows, greyed out, and does nothing (James, 4 Dec). */
  idle?: boolean
}) {
  const nowMs = nowOf(usePlayhead())
  const track = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  if (!(width > 0)) return null
  if (idle || !(lengthMs > 0)) {
    return (
      <div className="dm-scrub dm-scrub--idle" style={{ ...style, width }} aria-hidden="true">
        <span className="dm-scrub__track" />
      </div>
    )
  }
  const share = (ms: number) => Math.min(1, Math.max(0, ms / lengthMs))
  const timeAt = (e: { clientX: number }) => {
    const r = track.current?.getBoundingClientRect()
    if (!r || r.width <= 0) return 0
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * lengthMs
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    dragging.current = true
    onSeek(timeAt(e))
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) onSeek(timeAt(e))
  }
  const up = () => {
    dragging.current = false
  }
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 1000 : 100
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step : 0
    if (e.key === 'Home') {
      e.preventDefault()
      onSeek(0)
      return
    }
    if (e.key === 'End') {
      e.preventDefault()
      onSeek(lengthMs)
      return
    }
    if (d === 0) return
    e.preventDefault()
    e.stopPropagation()
    onSeek(Math.min(lengthMs, Math.max(0, nowMs + d)))
  }
  const at = share(nowMs) * 100
  return (
    <div
      ref={track}
      className="dm-scrub"
      style={{ ...style, width }}
      role="slider"
      tabIndex={0}
      aria-label="Jump to a moment"
      aria-valuemin={0}
      aria-valuemax={Math.round(lengthMs / 100) / 10}
      aria-valuenow={Math.round(nowMs / 100) / 10}
      aria-valuetext={`${clock(nowMs)} of ${clock(lengthMs)}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={key}
    >
      <span className="dm-scrub__track" aria-hidden="true" />
      <span className="dm-scrub__played" style={{ width: `${at}%` }} aria-hidden="true" />
      {marks ? (
        <>
          <span className="dm-scrub__mark" style={{ left: `${share(marks.start) * 100}%` }} aria-hidden="true" />
          <span className="dm-scrub__mark" style={{ left: `${share(marks.end) * 100}%` }} aria-hidden="true" />
        </>
      ) : null}
      <span className="dm-scrub__handle" style={{ left: `${at}%` }} aria-hidden="true" />
    </div>
  )
}
