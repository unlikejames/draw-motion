import { useCallback, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { MotionObject } from '../../render/scene'
import { MAX_FONT_SIZE, MAX_TEXT_LENGTH, MIN_FONT_SIZE, updateObject } from '../../store/objectEdits'
import { useEditorStoreApi } from '../../store/StoreContext'
import chevron from '../assets/figma/font-chevron.svg'
import { useFontLibrary } from '../fonts/FontContext'
import { boldWeight, canBold, regularWeight, weightAfterSwitch } from '../fonts/fonts'
import { FontMenu, useFamilyWeights } from './FontMenu'
import { CardShell } from './ObjectCard'
import { Swatches } from './Swatches'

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

/** The size field (64 px, Figma 269:3119): 8-400; arrow keys step by 1 (Shift: 10); typing counts when the field is left or Enter is pressed. */
function SizeField({ object }: { object: TextObject }) {
  const store = useEditorStoreApi()
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (raw: string) => {
    setDraft(null)
    const size = parseSize(raw)
    if (size !== null) store.getState().edit(updateObject(object.id, { fontSize: size }))
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      commit(e.currentTarget.value)
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const step = (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1)
      setDraft(null)
      store.getState().edit(updateObject(object.id, { fontSize: Math.round(object.fontSize) + step }))
    } else if (e.key === 'Escape') {
      setDraft(null)
    }
  }
  return (
    <input
      className="dm-objcard__size"
      aria-label="Text size"
      inputMode="numeric"
      value={draft ?? String(Math.round(object.fontSize))}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={(e) => commit(e.currentTarget.value)}
      onKeyDown={onKey}
    />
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

/** B (44 px, Figma 269:3121): bold on and off, indigo when bold; off for a font with one weight (R5.9). One undo step. */
function BoldButton({ object }: { object: TextObject }) {
  const store = useEditorStoreApi()
  const weights = useFamilyWeights(object.fontFamily ?? 'Inter')
  const able = weights !== null && canBold(weights)
  const bold = object.fontWeight >= 600
  return (
    <button
      type="button"
      className={bold && able ? 'dm-objcard__bold dm-objcard__bold--on' : 'dm-objcard__bold'}
      aria-label="Bold"
      aria-pressed={bold}
      disabled={!able}
      title={weights !== null && !able ? 'This font has one weight' : undefined}
      onClick={() => weights && store.getState().edit(updateObject(object.id, { fontWeight: bold ? regularWeight(weights) : boldWeight(weights) }))}
    >
      B
    </button>
  )
}

/**
 * The Text card (Figma "AFTER · Text" 272:2513): the words, then Font, size and B on one row, the swatches, Turn with the
 * path, Remove from path (R5.3).
 */
export function TextCard({ object, name }: { object: TextObject; name: string }) {
  const store = useEditorStoreApi()
  return (
    <CardShell object={object} name={name}>
      <WordsField object={object} />
      <div className="dm-objcard__group">
        <span className="dm-objcard__label">Font and size</span>
        <div className="dm-objcard__fontrow">
          <FontField object={object} />
          <SizeField object={object} />
          <BoldButton object={object} />
        </div>
      </div>
      <Swatches value={object.fill} onPick={(fill) => store.getState().edit(updateObject(object.id, { fill }))} />
    </CardShell>
  )
}
