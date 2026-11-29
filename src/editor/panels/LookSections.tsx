import type { MotionObject } from '../../render/scene'
import { choiceOf, nearestTakes, revealFor, TAKES, updateLook } from '../../store/lookEdits'
import type { RevealChoice } from '../../store/lookEdits'
import { useEditorStoreApi } from '../../store/StoreContext'
import { Row, Segmented, Stepper } from './Controls'
import { OnScreenBar } from './OnScreenBar'

const TAKES_OPTIONS = TAKES.map((t) => ({ value: t.seconds, label: t.label }))
const percent = (v: number) => `${Math.round(v * 100)}%`

/** One of Appear or Leave: the choice, then "Takes" (hidden for None and Stays). */
function Reveal({ object, which }: { object: MotionObject; which: 'enter' | 'exit' }) {
  const store = useEditorStoreApi()
  const look = object.look
  const current = look?.[which]
  const choice = choiceOf(current)
  const none = which === 'enter' ? 'None' : 'Stays'
  const options: { value: RevealChoice; label: string }[] = [
    { value: 'none', label: none },
    { value: 'fade', label: 'Fade' },
    { value: 'pop', label: 'Pop' },
    { value: 'wipe', label: 'Wipe' },
  ]
  const secondsKey = which === 'enter' ? 'enterDuration' : 'exitDuration'
  const edit = store.getState().edit
  return (
    <div className="dm-objcard__group">
      <Row label={which === 'enter' ? 'Appear' : 'Leave'}>
        <Segmented
          label={which === 'enter' ? 'Appear' : 'Leave'}
          value={choice}
          options={options}
          onPick={(c) => edit(updateLook(object.id, { [which]: c === 'none' ? undefined : revealFor(c, current) }))}
        />
      </Row>
      {choice !== 'none' ? (
        <Row label="Takes">
          <Segmented
            label={`${which === 'enter' ? 'Appear' : 'Leave'} takes`}
            value={nearestTakes(look?.[secondsKey])}
            options={TAKES_OPTIONS}
            onPick={(seconds) => edit(updateLook(object.id, { [secondsKey]: seconds }))}
          />
        </Row>
      ) : null}
    </div>
  )
}

/** On screen, Appear and Leave: the same on the Image and the Text card. */
export function TimingSections({ object }: { object: MotionObject }) {
  return (
    <>
      <OnScreenBar object={object} />
      <Reveal object={object} which="enter" />
      <Reveal object={object} which="exit" />
    </>
  )
}

/** A "from → to" pair of steppers. */
function Pair({ label, from, to, step, min, max, onFrom, onTo }: { label: string; from: number; to: number; step: number; min: number; max: number; onFrom: (v: number) => void; onTo: (v: number) => void }) {
  return (
    <Row label={label}>
      <span className="dm-mpair">
        <Stepper label={`${label} at the start`} value={from} step={step} min={min} max={max} format={percent} onChange={onFrom} />
        <span aria-hidden="true">→</span>
        <Stepper label={`${label} at the end`} value={to} step={step} min={min} max={max} format={percent} onChange={onTo} />
      </span>
    </Row>
  )
}

/** "While it moves": size and opacity, from → to. */
export function WhileItMoves({ object }: { object: MotionObject }) {
  const store = useEditorStoreApi()
  const look = object.look
  const edit = store.getState().edit
  const set = (patch: Parameters<typeof updateLook>[1]) => edit(updateLook(object.id, patch))
  return (
    <div className="dm-objcard__group">
      <span className="dm-objcard__label">While it moves</span>
      <Pair label="Size" from={look?.scaleFrom ?? 1} to={look?.scaleTo ?? 1} step={0.05} min={0.1} max={3} onFrom={(v) => set({ scaleFrom: v })} onTo={(v) => set({ scaleTo: v })} />
      <Pair label="Opacity" from={look?.opacityFrom ?? 1} to={look?.opacityTo ?? 1} step={0.05} min={0} max={1} onFrom={(v) => set({ opacityFrom: v })} onTo={(v) => set({ opacityTo: v })} />
    </div>
  )
}
