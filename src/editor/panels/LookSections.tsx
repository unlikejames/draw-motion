import { useState } from 'react'
import type { SpotKind, SpotMotion, SpotSpeed, SpotStrength } from '../../engine'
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
function Reveal({ object, which, bare = false }: { object: MotionObject; which: 'enter' | 'exit'; bare?: boolean }) {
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
  const title = which === 'enter' ? 'In' : 'Out'
  const body = (
    <>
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
    </>
  )
  return bare ? body : <Section title={which === 'enter' ? 'Appear' : 'Leave'}>{body}</Section>
}

/** On screen, Appear and Leave: the same on the Image and the Text card. */
export function TimingSections({ object }: { object: MotionObject }) {
  return (
    <>
      <OnScreenBar object={object} />
      <AnimationSection object={object} />
    </>
  )
}

type AnimTab = 'in' | 'loop' | 'out'
const ANIM_TABS: readonly { value: AnimTab; label: string }[] = [
  { value: 'in', label: 'In' },
  { value: 'loop', label: 'Loop' },
  { value: 'out', label: 'Out' },
]

/**
 * "Animation" (James, 2026-12-02; Figma 523:9274): how the object comes in, what it does on a loop, how it goes out, as
 * three tabs (the words Adobe's and Canva's presets use). It opens on Loop when the object has one, otherwise on In.
 */
export function AnimationSection({ object }: { object: MotionObject }) {
  const [tab, setTab] = useState<AnimTab>(object.spot ? 'loop' : 'in')
  return (
    <Section title="Animation">
      <Segmented label="Animation" value={tab} options={ANIM_TABS} onPick={setTab} />
      {tab === 'in' ? <Reveal object={object} which="enter" bare /> : null}
      {tab === 'loop' ? <LoopControls object={object} /> : null}
      {tab === 'out' ? <Reveal object={object} which="exit" bare /> : null}
    </Section>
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

const LOOP_ICONS: Record<SpotChoice, React.ReactNode> = {
  none: (
    <>
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M6.5 17.5 17.5 6.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  spin: (
    <>
      <path d="M19 12a7 7 0 1 1-2.05-4.95" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M17.5 3.5v4h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  breathe: (
    <>
      <circle cx="12" cy="12" r="4" fill="currentColor" />
      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 2.5" />
    </>
  ),
  bob: (
    <>
      <rect x="8" y="8" width="8" height="8" rx="2" fill="currentColor" />
      <path d="M12 2.5v3M10 4l2-1.5L14 4M12 21.5v-3M10 20l2 1.5 2-1.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  sway: (
    <>
      <rect x="8" y="4" width="8" height="10" rx="2" fill="currentColor" transform="rotate(-14 12 9)" />
      <path d="M5 18c4 3 10 3 14 0M5 18l.5-3M19 18l-.5-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
}

/** Loop (James, 2026-12-02): the five loops as picture tiles (each plays its loop on hover), then Speed, and Direction or Strength. */
export function LoopControls({ object, onSet }: { object: MotionObject; onSet?: (next: SpotMotion | undefined) => void }) {
  const store = useEditorStoreApi()
  const spot = object.spot
  const value: SpotChoice = spot?.kind ?? 'none'
  const set = onSet ?? ((next: SpotMotion | undefined) => store.getState().edit(updateObject(object.id, { spot: next })))
  const pick = (kind: SpotChoice) => set(kind === 'none' ? undefined : { ...spot, kind })
  const move = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (d === 0) return
    e.preventDefault()
    const next = SPOT_OPTIONS[(i + d + SPOT_OPTIONS.length) % SPOT_OPTIONS.length]
    if (next) pick(next.value)
  }
  return (
    <>
      <div className="dm-looptiles" role="radiogroup" aria-label="Loop">
        {SPOT_OPTIONS.map((o, i) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            tabIndex={o.value === value ? 0 : -1}
            className={o.value === value ? 'dm-looptile dm-looptile--on' : 'dm-looptile'}
            onClick={() => pick(o.value)}
            onKeyDown={(e) => move(e, i)}
          >
            <svg className={`dm-looptile__icon dm-looptile__icon--${o.value}`} width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              {LOOP_ICONS[o.value]}
            </svg>
            <span className="dm-looptile__label">{o.label}</span>
          </button>
        ))}
      </div>
      {spot ? (
        <>
          <Row label="Speed">
            <Segmented fixed label="Loop speed" value={spot.speed ?? 'normal'} options={SPEED_OPTIONS} onPick={(speed) => set({ ...spot, speed })} />
          </Row>
          {spot.kind === 'spin' ? (
            <Row label="Direction">
              <IconSegmented
                label="Spin direction"
                value={spot.direction ?? 'right'}
                options={[
                  { value: 'right', label: 'Clockwise', icon: LOOP_ICONS.spin },
                  { value: 'left', label: 'Anticlockwise', icon: <g transform="matrix(-1 0 0 1 24 0)">{LOOP_ICONS.spin}</g> },
                ]}
                onPick={(direction) => set({ ...spot, direction })}
              />
            </Row>
          ) : (
            <Row label="Strength">
              <Segmented fixed label="Loop strength" value={spot.strength ?? 'subtle'} options={STRENGTH_OPTIONS} onPick={(strength) => set({ ...spot, strength })} />
            </Row>
          )}
        </>
      ) : null}
    </>
  )
}

/** A two-way segmented control of icons (Spin's direction), each named for screen readers and on hover. */
function IconSegmented<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: readonly { value: T; label: string; icon: React.ReactNode }[]; onPick: (v: T) => void }) {
  return (
    <div className="dm-mseg dm-mseg--fixed" role="radiogroup" aria-label={label}>
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          aria-label={o.label}
          title={o.label}
          tabIndex={o.value === value ? 0 : -1}
          className={o.value === value ? 'dm-mseg__tab dm-mseg__tab--on' : 'dm-mseg__tab'}
          onClick={() => onPick(o.value)}
          onKeyDown={(e) => {
            const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
            if (d === 0) return
            e.preventDefault()
            const next = options[(i + d + options.length) % options.length]
            if (next) onPick(next.value)
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ verticalAlign: 'middle' }}>
            {o.icon}
          </svg>
        </button>
      ))}
    </div>
  )
}

/**
 * "On the spot" (Figma 510:9269): a small loop the object plays where it is. Spin adds Direction; Breathe, Bob and Sway add
 * Strength (Subtle by default). Every pick is one undo step.
 */
export function OnTheSpot({ object }: { object: MotionObject }) {
  return <AnimationSection object={object} />
}
