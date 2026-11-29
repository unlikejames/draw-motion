import { useRef } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import type { MotionObject } from '../../render/scene'
import { dragRange, onScreenRange, sceneSeconds, updateLook } from '../../store/lookEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { usePlayhead } from '../playhead'

const fmt = (s: number) => `${s.toFixed(1)}s`

/**
 * "On screen": when the object shows, as a bar over the whole scene (docs/design/manual-controls.md). Drag the bar or one of its
 * two handles; times snap to 0.1 s and the range is at least 0.3 s. A whole drag is one undo step. The white line is the playhead.
 */
export function OnScreenBar({ object }: { object: MotionObject }) {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const playhead = usePlayhead()
  const track = useRef<HTMLDivElement>(null)
  const length = sceneSeconds(scene)
  const range = onScreenRange(object.look, length)
  const grab = useRef<{ part: 'start' | 'end' | 'both'; offset: number } | null>(null)

  const timeAt = (e: { clientX: number }) => {
    const r = track.current?.getBoundingClientRect()
    if (!r || r.width <= 0) return 0
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * length
  }
  const write = (next: { start: number; end: number }) => {
    store.getState().edit(updateLook(object.id, { startAt: next.start, endAt: next.end }))
  }
  const down = (part: 'start' | 'end' | 'both') => (e: PointerEvent<HTMLElement>) => {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    grab.current = { part, offset: part === 'both' ? timeAt(e) - range.start : 0 }
    store.getState().beginGesture()
  }
  const move = (e: PointerEvent<HTMLElement>) => {
    const g = grab.current
    if (!g) return
    write(dragRange(range, length, g.part, timeAt(e) - g.offset))
  }
  const up = () => {
    if (!grab.current) return
    grab.current = null
    store.getState().endGesture()
  }
  const key = (part: 'start' | 'end') => (e: KeyboardEvent<HTMLElement>) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 0.1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -0.1 : 0
    if (d === 0) return
    e.preventDefault()
    write(dragRange(range, length, part, (part === 'start' ? range.start : range.end) + d))
  }

  const pct = (s: number) => `${(s / length) * 100}%`
  const lap = length * 1000
  const nowS = ((playhead % lap) + lap) % lap / 1000
  return (
    <div className="dm-msection dm-onscreen">
      <div className="dm-onscreen__head">
        <span className="dm-msection__head">On screen</span>
        <span className="dm-onscreen__range">
          {fmt(range.start)} – {fmt(range.end)}
        </span>
      </div>
      <div className="dm-onscreen__barwrap">
      <div ref={track} className="dm-onscreen__track">
        <div
          className="dm-onscreen__bar"
          style={{ left: pct(range.start), width: `calc(${pct(range.end - range.start)})` }}
          onPointerDown={down('both')}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <span
            className="dm-onscreen__grip dm-onscreen__grip--start"
            role="slider"
            tabIndex={0}
            aria-label="Appears at"
            aria-valuemin={0}
            aria-valuemax={length}
            aria-valuenow={range.start}
            aria-valuetext={fmt(range.start)}
            onPointerDown={down('start')}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onKeyDown={key('start')}
          />
          <span
            className="dm-onscreen__grip dm-onscreen__grip--end"
            role="slider"
            tabIndex={0}
            aria-label="Leaves at"
            aria-valuemin={0}
            aria-valuemax={length}
            aria-valuenow={range.end}
            aria-valuetext={fmt(range.end)}
            onPointerDown={down('end')}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onKeyDown={key('end')}
          />
        </div>
        <span className="dm-onscreen__playhead" style={{ left: pct(nowS) }} aria-hidden="true" />
      </div>
      <div className="dm-onscreen__ticks" aria-hidden="true">
        <span>0s</span>
        <span>{fmt(length / 2)}</span>
        <span>{fmt(length)}</span>
      </div>
      </div>
    </div>
  )
}
