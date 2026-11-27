import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../store/StoreContext'
import { figma } from './figma'
import { sceneDisplayName } from '../store/editorStore'

/**
 * A scene row's words: the scene's own name, the same everywhere (James, 2026-11-27; replaces Figma 287:6534's
 * "Scene 1 · Intro"). A renamed scene reads "James"; one never renamed reads "Scene 1".
 */
export function sceneRowLabel(index: number, name: string): string {
  return sceneDisplayName(name, index)
}

/**
 * What is ticked when the popover opens (James, 2026-11-27; replaces "all ticked" of 2026-11-25): only the scene on the
 * canvas. With one scene that is all of them, so "All" shows ticked.
 */
export function initialTicked(ids: readonly string[], currentId: string): Set<string> {
  return new Set(ids.includes(currentId) ? [currentId] : ids.slice(0, 1))
}

/** The button says what will happen: "Export 1 scene", "Export 3 scenes". */
export function exportButtonLabel(count: number): string {
  return `Export ${count} ${count === 1 ? 'scene' : 'scenes'}`
}

/** A ticked set after "All" is pressed: everything, or nothing when everything was ticked. */
export function toggleAll(ticked: ReadonlySet<string>, all: readonly string[]): Set<string> {
  return all.every((id) => ticked.has(id)) ? new Set() : new Set(all)
}

/** The Figma checkbox (287:6531): purple #6B3FD8 with a white tick. Unticked is an empty box (not in Figma). */
function Check({ label, checked, onChange, strong = false }: { label: string; checked: boolean; onChange: () => void; strong?: boolean }) {
  return (
    <label className={strong ? 'dm-exportpop__row dm-exportpop__row--all' : 'dm-exportpop__row'}>
      <input type="checkbox" className="dm-exportpop__input" checked={checked} onChange={onChange} />
      <span className="dm-exportpop__box" aria-hidden="true">
        {checked ? <img src={figma.top.check} alt="" width={18} height={18} /> : null}
      </span>
      {label}
    </label>
  )
}

/**
 * The Export popover (Figma 287:6527): "Export video", an "All" row, a line, one row per scene (only the scene on the
 * canvas ticked when it opens),
 * then the Export button, which says how many scenes and is off when none is ticked. Escape or a press outside closes it.
 */
export function ExportPopover({ onClose, onExport, anchor }: { onClose: () => void; onExport: (sceneIds: string[]) => void; anchor: HTMLElement | null }) {
  const scenes = useEditor((s) => s.scenes)
  const currentId = useEditor((s) => s.currentSceneId)
  const ids = scenes.map((s) => s.id)
  const [ticked, setTicked] = useState<Set<string>>(() => initialTicked(ids, currentId))
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null
      if (t && (ref.current?.contains(t) || anchor?.contains(t))) return
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('pointerdown', onDown, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('pointerdown', onDown, true)
    }
  }, [onClose, anchor])

  const chosen = ids.filter((id) => ticked.has(id))
  const toggle = (id: string) =>
    setTicked((t) => {
      const next = new Set(t)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <div className="dm-exportpop" ref={ref} role="dialog" aria-labelledby="dm-exportpop-title">
      <h2 id="dm-exportpop-title" className="dm-exportpop__title">
        Export video
      </h2>
      <div className="dm-exportpop__list">
        <Check label="All" strong checked={chosen.length === ids.length && ids.length > 0} onChange={() => setTicked((t) => toggleAll(t, ids))} />
        <div className="dm-exportpop__line" aria-hidden="true" />
        {scenes.map((s, i) => (
          <Check key={s.id} label={sceneRowLabel(i, s.name)} checked={ticked.has(s.id)} onChange={() => toggle(s.id)} />
        ))}
      </div>
      <button type="button" className="dm-export dm-exportpop__go" disabled={chosen.length === 0} onClick={() => onExport(chosen)}>
        <img src={figma.top.rocket} alt="" width={24} height={24} />
        {exportButtonLabel(chosen.length)}
      </button>
    </div>
  )
}
