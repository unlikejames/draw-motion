import { useCallback, useRef, useState } from 'react'
import { useEditor, useEditorStoreApi } from '../store/StoreContext'
import { ExportPopover } from './ExportPopover'
import { ExportWindow } from './export/ExportWindow'
import { figma } from './figma'
import sparkle from './assets/figma/ai-sparkle.svg'
import { Tooltip } from '../ui/Tooltip'
import { Squircle } from '../ui/Squircle'
import { AddButtons } from './AddButtons'

export const COMING_SOON = 'Coming soon'

/** Cmd on a Mac, Ctrl elsewhere. */
export function modKey(platform: string = typeof navigator === 'undefined' ? '' : navigator.platform): 'Cmd' | 'Ctrl' {
  return /mac|iphone|ipad/i.test(platform) ? 'Cmd' : 'Ctrl'
}

/** The shortcuts shown in the Undo and Redo tooltips, written as in Figma 338:8100 ("Undo ⌘Z"); Ctrl+Z off a Mac. */
export function historyTips(mod: 'Cmd' | 'Ctrl' = modKey()): { undo: string; redo: string } {
  return mod === 'Cmd' ? { undo: '⌘Z', redo: '⇧⌘Z' } : { undo: 'Ctrl+Z', redo: 'Shift+Ctrl+Z' }
}

function HistoryButton({ label, tip, icon, disabled, onClick }: { label: string; tip: string; icon: string; disabled: boolean; onClick: () => void }) {
  const id = `dm-tip-${label.toLowerCase()}`
  return (
    <span className="dm-topbar__slot">
      <button type="button" className="dm-round-button dm-hit" aria-label={label} aria-describedby={id} disabled={disabled} onClick={onClick}>
        <img src={icon} alt="" width={24} height={24} />
      </button>
      <Tooltip className="dm-topbar__tip" id={id} text={label} keys={tip} />
    </span>
  )
}

/**
 * The top bar (Figma "Top bar (new)" 287:4718): Undo, Redo, a thin line, then Export. Export opens the Export popover
 * (287:6527) just under the bar. "Edit with AI" (08) sits before Export when the editor gives it something to open. Switching scenes is not here; it belongs with "Create new scene" at the bottom.
 */
export function TopBar({ onExport, onEditWithAI }: { onExport?: (sceneIds: string[]) => void; onEditWithAI?: () => void }) {
  const store = useEditorStoreApi()
  const canUndo = useEditor((s) => s.undoStack.length > 0)
  const canRedo = useEditor((s) => s.redoStack.length > 0)
  const [open, setOpen] = useState(false)
  const exportRef = useRef<HTMLButtonElement>(null)
  const tips = historyTips()
  const [exporting, setExporting] = useState<string[] | null>(null)
  const close = useCallback(() => setOpen(false), [])
  const go = (ids: string[]) => {
    setOpen(false)
    if (onExport) onExport(ids)
    else setExporting(ids)
  }
  const closeExport = useCallback(() => {
    setExporting(null)
    exportRef.current?.focus()
  }, [])

  return (
    <header className="dm-topbar" aria-label="Top bar">
      {/* the bar's fill on its smoothed outline (20 left, 28 right); a layer of its own, so the tooltips and the Export
          popover under the bar are never clipped */}
      <Squircle as="span" className="dm-topbar__bg" aria-hidden="true" />
      <div className="dm-topbar__actions">
        <HistoryButton label="Undo" tip={tips.undo} icon={figma.top.undo} disabled={!canUndo} onClick={() => store.getState().undo()} />
        <HistoryButton label="Redo" tip={tips.redo} icon={figma.top.redo} disabled={!canRedo} onClick={() => store.getState().redo()} />
      </div>
      <span className="dm-topbar__divider" aria-hidden="true" />
      {/* Image, Text and Shape (James, 2026-12-02; Figma 525:9269) */}
      <AddButtons />
      <span className="dm-topbar__divider" aria-hidden="true" />
      {/* Figma "Apple look" 08 (400:19832): next to Export, opens the result stage with this scene as version 1 */}
      {onEditWithAI ? (
        <button type="button" className="dm-pill dm-edit-ai dm-hit" data-tour="edit-ai" onClick={onEditWithAI}>
          <img className="dm-pill__icon" src={sparkle} alt="" width={16} height={16} />
          <span className="dm-pill__label">Edit with AI</span>
        </button>
      ) : null}
      <button
        type="button"
        ref={exportRef}
        className="dm-pill dm-export dm-hit"
        data-tour="export"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <img className="dm-pill__icon" src={figma.top.rocket} alt="" width={24} height={24} />
        <span className="dm-pill__label">Export</span>
      </button>
      {open ? <ExportPopover onClose={close} onExport={go} anchor={exportRef.current} /> : null}
      {exporting ? <ExportWindow sceneIds={exporting} onClose={closeExport} /> : null}
    </header>
  )
}
