import type { Ref } from 'react'
import type { Feel } from '../../engine'
import { Button, Select, Slider, Toggle } from '../../ui'
import type { DevActions, DevState } from './devStore'

// TEMPORARY: the controls of the dev test page, kept apart from the page logic so they are easy to test.

const FEELS: { value: Feel; label: string }[] = [
  { value: 'glide', label: 'Glide' },
  { value: 'bounce', label: 'Bounce' },
  { value: 'zip', label: 'Zip' },
  { value: 'steady', label: 'Steady' },
]

const percent = (v: number) => `${Math.round(v)}%`

export interface TransportProps {
  playing: boolean
  onPlay: () => void
  onPause: () => void
  onRestart: () => void
  clockRef?: Ref<HTMLOutputElement>
}

/** Play or pause, start again, and the clock. */
export function Transport({ playing, onPlay, onPause, onRestart, clockRef }: TransportProps) {
  return (
    <div className="dev-transport">
      {playing ? (
        <Button onClick={onPause}>Pause</Button>
      ) : (
        <Button variant="primary" onClick={onPlay}>
          Play
        </Button>
      )}
      <Button onClick={onRestart}>Start again</Button>
      <output ref={clockRef} className="dev-clock" aria-label="Time">
        0.0 s
      </output>
    </div>
  )
}

export interface ControlPanelProps {
  state: DevState
  actions: Pick<DevActions, 'setFeel' | 'setSpeed' | 'setSpacing' | 'setSmoothness' | 'setLoop' | 'setReverse' | 'setFaceDirection' | 'setStarStops'>
}

/** Feel picker, speed, spacing, smoothness, and the loop, reverse and face switches. */
export function ControlPanel({ state, actions }: ControlPanelProps) {
  return (
    <>
      <Select label="Feel" value={state.feel} options={FEELS} onChange={actions.setFeel} />
      <Slider label="Speed" value={state.speed} min={0} max={100} onChange={actions.setSpeed} format={percent} />
      <Slider label="Spacing" value={state.spacing} min={0} max={100} onChange={actions.setSpacing} format={percent} />
      <Slider
        label="Smoothness"
        value={Math.round(state.smoothness * 100)}
        min={0}
        max={100}
        onChange={(v) => actions.setSmoothness(v / 100)}
        format={percent}
      />
      <div className="dev-toggles">
        <Toggle label="Loop" checked={state.loop} onChange={actions.setLoop} />
        <Toggle label="Reverse" checked={state.reverse} onChange={actions.setReverse} />
        <Toggle label="Face where it goes" checked={state.faceDirection} onChange={actions.setFaceDirection} />
        <Toggle label="Star stops at the pause" checked={state.starStops} onChange={actions.setStarStops} />
      </div>
    </>
  )
}
