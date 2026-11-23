import type { KeyboardEvent, ReactNode } from 'react'
import { useEditor, useEditorStoreApi } from '../store/StoreContext'
import type { ToolId } from '../store/editorStore'
import { CircleShapeIcon, CursorIcon, FreehandIcon, PenIcon, SpiralShapeIcon, SquareShapeIcon, StarShapeIcon } from './icons'
import { COMING_SOON } from './TopBar'

const TOOLS: { id: ToolId; label: string; icon: ReactNode }[] = [
  { id: 'move', label: 'Move', icon: <CursorIcon /> },
  { id: 'freehand', label: 'Freehand', icon: <FreehandIcon /> },
  { id: 'pen', label: 'Pen', icon: <PenIcon /> },
]

const SHAPES: { label: string; icon: ReactNode }[] = [
  { label: 'Square', icon: <SquareShapeIcon size={22} /> },
  { label: 'Circle', icon: <CircleShapeIcon size={22} /> },
  { label: 'Star', icon: <StarShapeIcon size={22} /> },
  { label: 'Spiral', icon: <SpiralShapeIcon size={22} /> },
]

/**
 * The Tools list. Choosing a tool only marks it: nothing is drawn yet.
 * One tool is always active. Move is white, Freehand indigo, Pen orange.
 */
export function ToolsPanel() {
  const store = useEditorStoreApi()
  const active = useEditor((s) => s.tool)

  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
    if (step === 0) return
    e.preventDefault()
    const next = TOOLS[(index + step + TOOLS.length) % TOOLS.length]
    if (!next) return
    store.getState().setTool(next.id)
    document.getElementById(`dm-tool-${next.id}`)?.focus()
  }

  return (
    <section className="dm-tools" aria-labelledby="dm-tools-title">
      <h2 id="dm-tools-title" className="dm-panel__title">
        Tools
      </h2>
      <div role="radiogroup" aria-label="Tools" className="dm-tools__list">
        {TOOLS.map((tool, index) => {
          const isActive = tool.id === active
          return (
            <button
              key={tool.id}
              id={`dm-tool-${tool.id}`}
              type="button"
              role="radio"
              aria-checked={isActive}
              tabIndex={isActive ? 0 : -1}
              className={`dm-tool dm-tool--${tool.id}${isActive ? ' dm-tool--active' : ''}`}
              onClick={() => store.getState().setTool(tool.id)}
              onKeyDown={(e) => onKeyDown(e, index)}
            >
              {tool.icon}
              {tool.label}
            </button>
          )
        })}
      </div>
      <div className="dm-shapes">
        {SHAPES.map((shape) => (
          <button key={shape.label} type="button" className="dm-shape" aria-label={shape.label} aria-disabled="true" title={`${shape.label}: ${COMING_SOON}`}>
            {shape.icon}
          </button>
        ))}
      </div>
    </section>
  )
}
