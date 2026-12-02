import type { SpotDirection, SpotKind, SpotMotion, SpotSpeed, SpotStrength } from '../../engine'
import type { MotionObject } from '../../render/scene'
import { updateObject } from '../../store/objectEdits'
import { choiceOf, nearestTakes, revealFor, TAKES, updateLook } from '../../store/lookEdits'
import type { RevealChoice } from '../../store/lookEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { Row, Section, Segmented, Stepper } from './Controls'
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
  const title = which === 'enter' ? 'Appear' : 'Leave'
  return (
    <Section title={title}>
      <Segmented
        label={title}
        value={choice}
        options={options}
        onPick={(c) => edit(updateLook(object.id, { [which]: c === 'none' ? undefined : revealFor(c, current) }))}
      />
      {choice !== 'none' ? (
        <Row label="Takes">
          <Segmented
            fixed
            label={`${title} takes`}
            value={nearestTakes(look?.[secondsKey])}
            options={TAKES_OPTIONS}
            onPick={(seconds) => edit(updateLook(object.id, { [secondsKey]: seconds }))}
          />
        </Row>
      ) : null}
    </Section>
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
  // an object on the spot does not move along anything: the same change reads "Over time" (Figma 510:9269)
  const spot = useEditor((s) => s.document.paths.find((p) => p.id === object.pathId)?.spot === true)
  const look = object.look
  const edit = store.getState().edit
  const set = (patch: Parameters<typeof updateLook>[1]) => edit(updateLook(object.id, patch))
  return (
    <Section title={spot ? 'Over time' : 'While it moves'}>
      <Pair label="Size" from={look?.scaleFrom ?? 1} to={look?.scaleTo ?? 1} step={0.05} min={0.1} max={3} onFrom={(v) => set({ scaleFrom: v })} onTo={(v) => set({ scaleTo: v })} />
      <Pair label="Opacity" from={look?.opacityFrom ?? 1} to={look?.opacityTo ?? 1} step={0.05} min={0} max={1} onFrom={(v) => set({ opacityFrom: v })} onTo={(v) => set({ opacityTo: v })} />
    </Section>
  )
}

type SpotChoice = 'none' | SpotKind
const SPOT_OPTIONS: readonly { value: SpotChoice; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'spin', label: 'Spin' },
  { value: 'breathe', label: 'Breathe' },
  { value: 'bob', label: 'Bob' },
  { value: 'sway', label: 'Sway' },
]
const SPEED_OPTIONS: readonly { value: SpotSpeed; label: string }[] = [
  { value: 'slow', label: 'Slow' },
  { value: 'normal', label: 'Normal' },
  { value: 'fast', label: 'Fast' },
]
const STRENGTH_OPTIONS: readonly { value: SpotStrength; label: string }[] = [
  { value: 'subtle', label: 'Subtle' },
  { value: 'normal', label: 'Normal' },
  { value: 'strong', label: 'Strong' },
]
const DIRECTION_OPTIONS: readonly { value: SpotDirection; label: string }[] = [
  { value: 'right', label: '↻ Right' },
  { value: 'left', label: '↺ Left' },
]

/**
 * "On the spot" (Figma 510:9269): a small loop the object plays where it is. Spin adds Direction; Breathe, Bob and Sway add
 * Strength (Subtle by default). Every pick is one undo step.
 */
export function OnTheSpot({ object }: { object: MotionObject }) {
  const store = useEditorStoreApi()
  const spot = object.spot
  const set = (next: SpotMotion | undefined) => store.getState().edit(updateObject(object.id, { spot: next }))
  return (
    <Section title="On the spot">
      <Segmented
        label="On the spot"
        value={spot?.kind ?? 'none'}
        options={SPOT_OPTIONS}
        onPick={(kind) => set(kind === 'none' ? undefined : { ...spot, kind })}
      />
      {spot ? (
        <>
          <Row label="Speed">
            <Segmented fixed label="On the spot speed" value={spot.speed ?? 'normal'} options={SPEED_OPTIONS} onPick={(speed) => set({ ...spot, speed })} />
          </Row>
          {spot.kind === 'spin' ? (
            <Row label="Direction">
              <Segmented fixed label="Spin direction" value={spot.direction ?? 'right'} options={DIRECTION_OPTIONS} onPick={(direction) => set({ ...spot, direction })} />
            </Row>
          ) : (
            <Row label="Strength">
              <Segmented fixed label="On the spot strength" value={spot.strength ?? 'subtle'} options={STRENGTH_OPTIONS} onPick={(strength) => set({ ...spot, strength })} />
            </Row>
          )}
        </>
      ) : null}
    </Section>
  )
}
