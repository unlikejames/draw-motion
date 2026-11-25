import type { KeyboardEvent } from 'react'
import { useEditor, useEditorStoreApi } from '../store/StoreContext'
import type { EditorStoreApi, ToolId } from '../store/editorStore'
import { figma } from './figma'
import { nextPathId, pathFromCurve } from './draw/newPath'
import { shapeForScene } from './draw/shapes'
import type { ShapeKind } from './draw/shapes'

/** The tool rows (Figma 271:2606, 271:2611): the label and the key that picks it. */
export const TOOLS: { id: ToolId; label: string; key: string; icon: string }[] = [
  { id: 'move', label: 'Move', key: 'V', icon: figma.tool.move.default },
  { id: 'freehand', label: 'Draw a path', key: 'P', icon: figma.tool.freehand.active },
]

/** The ready-made paths (Figma 271:2619), each with its tooltip. */
export const SHAPES: { kind: ShapeKind; label: string; icon: string }[] = [
  { kind: 'square', label: 'Square path', icon: figma.shape.square },
  { kind: 'circle', label: 'Circle path', icon: figma.shape.circle },
  { kind: 'star', label: 'Star path', icon: figma.shape.star },
  { kind: 'spiral', label: 'Spiral path', icon: figma.shape.spiral },
]

/** One click: a path of that shape in the middle of the scene, 40% of its shorter side, selected, tool Move. One undo step. */
export function addShapePath(store: EditorStoreApi, kind: ShapeKind): void {
  const { document } = store.getState()
  const curve = shapeForScene(kind, document)
  store.getState().addFinishedPath(pathFromCurve(nextPathId(document), curve.anchors, curve.closed))
}

/**
 * The tools at the top of the left panel (Figma "Left panel — simplified, dark" 271:2605): no heading; Move (V) and
 * "Draw a path" (P) as full-width rows, the active one primary purple; then "Or start from a ready-made path" above the
 * square, circle, star and spiral buttons, each with its tooltip.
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
    <section className="dm-tools" aria-label="Tools">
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
              aria-label={tool.label}
              aria-keyshortcuts={tool.key}
              tabIndex={isActive ? 0 : -1}
              className={`dm-tool dm-tool--${tool.id}${isActive ? ' dm-tool--active' : ''}`}
              onClick={() => store.getState().setTool(tool.id)}
              onKeyDown={(e) => onKeyDown(e, index)}
            >
              <img src={tool.icon} alt="" width={24} height={24} />
              <span className="dm-tool__label">{tool.label}</span>
              <kbd className="dm-tool__key" aria-hidden="true">
                {tool.key}
              </kbd>
            </button>
          )
        })}
      </div>
      <div className="dm-ready">
        <p className="dm-ready__label">Or start from a ready-made path</p>
        <div className="dm-shapes">
          {SHAPES.map((shape) => (
            <span key={shape.kind} className="dm-shape__slot">
              <button type="button" className="dm-shape" aria-label={shape.label} onClick={() => addShapePath(store, shape.kind)}>
                <img src={shape.icon} alt="" width={24} height={24} />
              </button>
              <span className="dm-shape__tip" role="tooltip" id={`dm-shape-tip-${shape.kind}`}>
                {shape.label}
              </span>
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
