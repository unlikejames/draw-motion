import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Point } from '../../engine'
import type { MotionObject } from '../../render/scene'
import { TEXT_LINE_HEIGHT, textFont } from '../../render/drawObject'
import { fillCss } from '../../render/fill'
import { MAX_TEXT_LENGTH, updateObject } from '../../store/objectEdits'
import { useEditorStoreApi } from '../../store/StoreContext'

type TextObject = Extract<MotionObject, { kind: 'text' }>

/**
 * Typing into a text on the canvas (James, 2 Dec): a double-click opens the words in place, in the text's own font, size,
 * colour and turn. The scene pauses while you type. Enter or a click away keeps the words, Escape puts the old ones back;
 * an empty text keeps its old words. The whole edit is one undo step.
 */
export function TextEditor({ object, center, angle, scale, onDone }: { object: TextObject; center: Point; angle: number; scale: number; onDone: () => void }) {
  const store = useEditorStoreApi()
  const ref = useRef<HTMLTextAreaElement>(null)
  const original = useRef(object.text)
  const [value, setValue] = useState(object.text)
  const closed = useRef(false)

  useEffect(() => {
    const s = store.getState()
    const wasPlaying = s.playing
    s.beginGesture()
    s.setEditingText(object.id)
    if (wasPlaying) s.setPlaying(false)
    const el = ref.current
    el?.focus()
    el?.select()
    return () => {
      const st = store.getState()
      st.endGesture()
      st.setEditingText(null)
      if (wasPlaying) st.setPlaying(true)
    }
    // opened once per text
  }, [object.id])

  const finish = (keep: boolean) => {
    if (closed.current) return
    closed.current = true
    const words = value.replace(/\s*\n\s*/g, ' ')
    if (!keep || !words.trim()) store.getState().edit(updateObject(object.id, { text: original.current }))
    onDone()
  }

  const fill = fillCss(object.fill)
  const gradient = fill.startsWith('linear-gradient')
  const style = {
    left: center.x,
    top: center.y,
    transform: `translate(-50%, -50%) rotate(${angle}rad)`,
    font: textFont({ ...object, fontSize: object.fontSize * scale }),
    lineHeight: TEXT_LINE_HEIGHT,
    textAlign: object.textAlign ?? 'center',
    maxWidth: object.maxWidth ? object.maxWidth * scale : undefined,
    minWidth: object.fontSize * scale,
    ...(gradient ? { backgroundImage: fill, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', caretColor: '#8b6cf0' } : { color: fill, caretColor: fill }),
    fieldSizing: 'content',
  } as CSSProperties

  return (
    <textarea
      ref={ref}
      className="dm-texteditor"
      aria-label="Text"
      rows={1}
      spellCheck={false}
      value={value}
      maxLength={MAX_TEXT_LENGTH}
      style={style}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
      onChange={(e) => {
        const next = e.target.value.replace(/\n/g, '')
        setValue(next)
        if (next.trim()) store.getState().edit(updateObject(object.id, { text: next }))
      }}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') {
          e.preventDefault()
          finish(true)
        }
        if (e.key === 'Escape') {
          e.preventDefault()
          finish(false)
        }
      }}
    />
  )
}
