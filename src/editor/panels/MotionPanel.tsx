import { setLoop, setReverse, setSmoothness, setSpeed } from '../../store/documentEdits'
import { sliderToSmoothness, smoothnessToSlider } from '../../store/smoothMap'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { Slider } from '../../ui'

function FilmReelIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="10" fill="#6366F1" />
      <circle cx="12" cy="12" r="2" fill="#1C1917" />
      <circle cx="12" cy="6.2" r="2" fill="#1C1917" />
      <circle cx="17.5" cy="10.2" r="2" fill="#1C1917" />
      <circle cx="15.4" cy="16.6" r="2" fill="#1C1917" />
      <circle cx="8.6" cy="16.6" r="2" fill="#1C1917" />
      <circle cx="6.5" cy="10.2" r="2" fill="#1C1917" />
    </svg>
  )
}

function Switch({ id, label, on, onChange }: { id: string; label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="dm-switch-row">
      <span id={`${id}-label`} className="dm-switch-row__label">
        {label}
      </span>
      <button type="button" id={id} role="switch" aria-checked={on} aria-labelledby={`${id}-label`} className="dm-switch" onClick={() => onChange(!on)}>
        <span className="dm-switch__track" aria-hidden="true">
          <span className="dm-switch__knob" />
        </span>
      </button>
    </div>
  )
}

/** The Motion panel: smoothness and speed sliders, and the Loop and Reverse switches. */
export function MotionPanel({ pathId }: { pathId: string }) {
  const store = useEditorStoreApi()
  const motion = useEditor((s) => s.document.paths.find((p) => p.id === pathId)?.motion)
  if (!motion) return null

  const edit = store.getState().edit
  const begin = () => store.getState().beginGesture()
  const end = () => store.getState().endGesture()

  return (
    <section className="dm-motion" aria-labelledby="dm-motion-title">
      <div className="dm-panel dm-card dm-motion__panel">
        <h2 id="dm-motion-title" className="dm-panel__title dm-motion__title">
          <FilmReelIcon />
          Motion Panel
        </h2>
        <Slider
          label="Smoothness"
          value={smoothnessToSlider(motion.smoothness)}
          min={0}
          max={100}
          hideValue
          format={(v) => `${Math.round(v)} percent`}
          onChange={(v) => edit(setSmoothness(pathId, sliderToSmoothness(v)))}
          onGestureStart={begin}
          onGestureEnd={end}
        />
        <Slider
          label="Speed"
          value={motion.speed}
          min={0}
          max={100}
          hideValue
          format={(v) => `${Math.round(v)} percent`}
          onChange={(v) => edit(setSpeed(pathId, v))}
          onGestureStart={begin}
          onGestureEnd={end}
        />
      </div>
      <div className="dm-motion__controls">
        <Switch id="dm-loop" label="Loop" on={motion.loop} onChange={(on) => edit(setLoop(pathId, on))} />
        <span className="dm-motion__divider" aria-hidden="true" />
        <Switch id="dm-reverse" label="Reverse" on={motion.reverse} onChange={(on) => edit(setReverse(pathId, on))} />
      </div>
    </section>
  )
}
