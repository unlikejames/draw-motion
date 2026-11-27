import type { KeyboardEvent } from 'react'
import { useEditor, useEditorStoreApi } from '../store/StoreContext'
import type { EditorStoreApi, ToolId } from '../store/editorStore'
import { figma } from './figma'
import { nextPathId, pathFromCurve } from './draw/newPath'
import { shapeForScene } from './draw/shapes'
import type { ShapeKind } from './draw/shapes'
import presetArc from './assets/figma/preset-arc.svg'
import presetCircle from './assets/figma/preset-circle.svg'
import presetLine from './assets/figma/preset-line.svg'

/** The tool rows (Figma 271:2606, 271:2611): the label and the key that picks it. */
export const TOOLS: { id: ToolId; label: string; key: string; icon: string }[] = [
  { id: 'move', label: 'Move', key: 'V', icon: figma.tool.move.default },
  { id: 'freehand', label: 'Draw a path', key: 'P', icon: figma.tool.freehand.active },
]

/** The preset paths (Figma 275:21416), in order: the short name under the tile and the full name in its tooltip. */
export const SHAPES: { kind: ShapeKind; name: string; label: string; icon: string }[] = [
  { kind: 'line', name: 'Line', label: 'Line path', icon: presetLine },
  { kind: 'arc', name: 'Arc', label: 'Arc path', icon: presetArc },
  { kind: 'circle', name: 'Circle', label: 'Circle path', icon: presetCircle },
  { kind: 'spiral', name: 'Spiral', label: 'Spiral path', icon: figma.shape.spiral },
]

/** One click: a path of that shape in the middle of the scene, 40% of its shorter side, selected, tool Move. One undo step. */
export function addShapePath(store: EditorStoreApi, kind: ShapeKind): void {
  const { document } = store.getState()
  const curve = shapeForScene(kind, document)
  store.getState().addFinishedPath(pathFromCurve(nextPathId(document), curve.anchors, curve.closed))
}

/**
 * The tools at the top of the left panel (Figma "AFTER" 275:21401): no heading; Move (V) and "Draw a path" (P) as
 * full-width rows, the active one primary purple; a line; then "Preset paths": Line, Arc, Circle and Spiral tiles with their
 * names under them (no tooltip, James 27 Nov; each keeps its spoken name, "Arc path"). A click adds that path in the middle
 * of the scene, selected.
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
              data-tour={tool.id === 'freehand' ? 'draw' : undefined}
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
      <hr className="dm-divider" />
      <div className="dm-ready">
        <p className="dm-ready__label">Preset paths</p>
        <div className="dm-shapes">
          {SHAPES.map((shape) => (
            <span key={shape.kind} className="dm-shape__slot">
              <button type="button" className="dm-shape" aria-label={shape.label} onClick={() => addShapePath(store, shape.kind)}>
                <img src={shape.icon} alt="" width={24} height={24} />
              </button>
              {/* no tooltip (James, 27 Nov): the name under the tile is enough; the button keeps its spoken name */}
              <span className="dm-shape__name" aria-hidden="true">
                {shape.name}
              </span>
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
