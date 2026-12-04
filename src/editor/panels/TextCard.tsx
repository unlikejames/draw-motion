import { useCallback, useRef, useState } from 'react'
import type { MotionObject } from '../../render/scene'
import { MAX_FONT_SIZE, MAX_TEXT_LENGTH, MIN_FONT_SIZE, updateObject } from '../../store/objectEdits'
import { useEditorStoreApi } from '../../store/StoreContext'
import chevron from '../assets/figma/font-chevron.svg'
import { useFontLibrary } from '../fonts/FontContext'
import { weightAfterSwitch } from '../fonts/fonts'
import { FontMenu } from './FontMenu'
import { CardShell, PutOnPathButton, TurnWithPath, useOnTheSpot } from './ObjectCard'
import { figma } from '../figma'
import switchOn from '../assets/figma/card-switch-on.svg'
import { ColourRow } from './ColourRow'
import { Row, Section, Segmented, Stepper } from './Controls'
import { TimingSections, WhileItMoves } from './LookSections'
import { FillControls } from './FillControls'
import { firstFillColour } from '../../render/fill'

type TextObject = Extract<MotionObject, { kind: 'text' }>

/** The size typed into the size field, kept in 8-400; null when it is not a number. */
export function parseSize(raw: string): number | null {
  const n = Number(raw.replace(',', '.').trim())
  if (!Number.isFinite(n) || raw.trim() === '') return null
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(n)))
}

/** The words: one line; the scene changes as you type; one undo step when the field is left or Enter is pressed (R5.3, R5.5). */
function WordsField({ object }: { object: TextObject }) {
  const store = useEditorStoreApi()
  const family = object.fontFamily ?? 'Inter'
  const end = () => store.getState().endGesture()
  return (
    <div className="dm-objcard__group">
      <label htmlFor="dm-text-words" className="dm-objcard__label">
        Text
      </label>
      <input
        id="dm-text-words"
        className="dm-objcard__field dm-objcard__words"
        style={{ fontFamily: `"${family}", Inter, sans-serif`, fontWeight: object.fontWeight }}
        value={object.text}
        maxLength={MAX_TEXT_LENGTH}
        onFocus={() => store.getState().beginGesture()}
        onChange={(e) => store.getState().edit(updateObject(object.id, { text: e.target.value }))}
        onBlur={end}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            end()
            store.getState().beginGesture() // still in the field: the next typing is its own step
          }
        }}
      />
    </div>
  )
}

/** The Font field (170 px, Figma 269:3047) that opens the Font menu. */
function FontField({ object }: { object: TextObject }) {
  const store = useEditorStoreApi()
  const fonts = useFontLibrary()
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const family = object.fontFamily ?? 'Inter'
  const close = useCallback(() => setOpen(false), [])
  const pick = (name: string, weights: readonly number[]) => {
    setOpen(false)
    void fonts.load(name)
    store.getState().edit(updateObject(object.id, { fontFamily: name, fontWeight: weightAfterSwitch(object.fontWeight, weights) }))
    button.current?.focus()
  }
  return (
    <span className="dm-objcard__fontslot">
      <button
        ref={button}
        type="button"
        className="dm-objcard__font"
        aria-label={`Font: ${family}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        style={{ fontFamily: `"${family}", Inter, sans-serif` }}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="dm-objcard__fontname">{family}</span>
        <img src={chevron} alt="" width={16} height={16} />
      </button>
      {open ? <FontMenu value={family} onPick={pick} onClose={close} anchor={button.current} /> : null}
    </span>
  )
}

const WEIGHTS = [
  { value: 400, label: 'Regular' },
  { value: 700, label: 'Bold' },
  { value: 900, label: 'Black' },
] as const
const ALIGNS = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Centre' },
  { value: 'right', label: 'Right' },
] as const
/** The nearest of the three weights: a text with another weight shows as that one until the person taps. */
const nearestWeight = (w: number): number => WEIGHTS.reduce((best, o) => (Math.abs(o.value - w) < Math.abs(best - w) ? o.value : best), 700 as number)

/**
 * The Text card (docs/design/manual-controls.md, Figma 465:11612): the words, Style (font, size, weight, colour, align), On
 * screen, Appear and Leave, While it moves, Remove from path. Put on a path and Turn with the path as on a picture's card. Every control writes the field the AI plan writes; one undo step each.
 */
export function TextCard({ object, name }: { object: TextObject; name: string }) {
  const store = useEditorStoreApi()
  const edit = store.getState().edit
  return (
    <CardShell object={object} name={name} manual>
      <WordsField object={object} />
      {/* like a picture's card (James, 3 Dec): put it on a path, then turn with it */}
      <div className="dm-objcard__actions">
        <PutOnPathButton object={object} />
      </div>
      <TurnWithPath object={object} hint={false} />
      <CurveAlongPath object={object} />
      <Section title="Style">
        {/* font and size side by side (James, 2026-12-02): the font takes the room, the size its own */}
        <div className="dm-mrow dm-textfont">
          <FontField object={object} />
          <Stepper
            label="Text size"
            value={Math.round(object.fontSize)}
            step={2}
            min={12}
            max={MAX_FONT_SIZE}
            format={(v) => String(v)}
            wide
            onChange={(fontSize) => edit(updateObject(object.id, { fontSize }))}
          />
        </div>
        <Row label="Weight">
          <Segmented fixed label="Weight" value={nearestWeight(object.fontWeight)} options={WEIGHTS} onPick={(fontWeight) => edit(updateObject(object.id, { fontWeight }))} />
        </Row>
        <FillControls
          name="Text"
          value={object.fill}
          onChange={(fill) => edit(updateObject(object.id, { fill }))}
          colour={<ColourRow label="Text colour" value={firstFillColour(object.fill)} onPick={(fill) => edit(updateObject(object.id, { fill }))} />}
        />
        <Row label="Align">
          <Segmented fixed label="Align" value={object.textAlign ?? 'center'} options={ALIGNS} onPick={(textAlign) => edit(updateObject(object.id, { textAlign }))} />
        </Row>
      </Section>
      <TimingSections object={object} />
      <WhileItMoves object={object} />
    </CardShell>
  )
}

/** "Curve along the path" (James, 2026-12-04): on, the letters follow the line of the path in one line. One undo step. */
function CurveAlongPath({ object }: { object: TextObject }) {
  const store = useEditorStoreApi()
  const spot = useOnTheSpot(object)
  const on = object.curve === true
  // on the spot there is no line to follow
  if (spot) return null
  return (
    <div className="dm-objcard__switch">
      <span className="dm-switch-row__text">
        <span id="dm-curve-label" className="dm-objcard__switch-label">
          Curve along the path
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby="dm-curve-label"
        className="dm-switch dm-objcard__toggle"
        onClick={() => store.getState().edit(updateObject(object.id, { curve: !on }))}
      >
        <img src={on ? switchOn : figma.motion.switchOff} alt="" width={40} height={24} />
      </button>
    </div>
  )
}
