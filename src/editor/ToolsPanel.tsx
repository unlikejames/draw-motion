import type { KeyboardEvent } from 'react'
import { useEditor, useEditorStoreApi } from '../store/StoreContext'
import type { EditorStoreApi, ToolId } from '../store/editorStore'
import { figma } from './figma'
import { nextPathId, pathFromCurve } from './draw/newPath'
import { shapeForScene } from './draw/shapes'
import type { ShapeKind } from './draw/shapes'

const TOOLS: { id: ToolId; label: string }[] = [
  { id: 'move', label: 'Move' },
  { id: 'freehand', label: 'Freehand' },
]

const SHAPES: { kind: ShapeKind; label: string; icon: string }[] = [
  { kind: 'square', label: 'Square', icon: figma.shape.square },
  { kind: 'circle', label: 'Circle', icon: figma.shape.circle },
  { kind: 'star', label: 'Star', icon: figma.shape.star },
  { kind: 'spiral', label: 'Spiral', icon: figma.shape.spiral },
]

/** One click: a path of that shape in the middle of the scene, 40% of its shorter side, selected, tool Move. One undo step. */
export function addShapePath(store: EditorStoreApi, kind: ShapeKind): void {
  const { document } = store.getState()
  const curve = shapeForScene(kind, document)
  store.getState().addFinishedPath(pathFromCurve(nextPathId(document), curve.anchors, curve.closed))
}

/** The picture a tool row shows. Figma swaps the icons with the active tool, so this follows the Tools component set (25:1186). */
export function toolIcon(tool: ToolId, active: ToolId): string {
  if (tool === 'move') return active === 'move' ? figma.tool.move.active : figma.tool.move.default
  if (active === 'freehand') return figma.tool.freehand.active
  if (active === 'move') return figma.tool.freehand.whenMove
  return figma.tool.freehand.default
}

/**
 * The Tools list. Choosing a tool only marks it: nothing is drawn yet.
 * One tool is always active. Move is white, Freehand indigo. There is no Pen tool (Figma 25:1186).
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
              <img src={toolIcon(tool.id, active)} alt="" width={24} height={24} />
              {tool.label}
            </button>
          )
        })}
      </div>
      <div className="dm-shapes">
        {SHAPES.map((shape) => (
          <button key={shape.label} type="button" className="dm-shape dm-hit" aria-label={shape.label} title={`Add a ${shape.label.toLowerCase()} path`} onClick={() => addShapePath(store, shape.kind)}>
            <img src={shape.icon} alt="" width={24} height={24} />
          </button>
        ))}
      </div>
    </section>
  )
}
