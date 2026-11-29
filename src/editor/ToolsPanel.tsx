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
import drawIcon from './assets/figma/tool-draw-18.svg'
import moveIcon from './assets/figma/tool-move-18.svg'
import { Tooltip } from '../ui/Tooltip'

/**
 * The two segments of the tool switch (Figma "Apple look" 419:12227): the word shown, the spoken name, the key that picks
 * it (now in the tooltip) and the 18 px white icon.
 */
export const TOOLS: { id: ToolId; word: string; label: string; key: string; icon: string }[] = [
  { id: 'move', word: 'Move', label: 'Move', key: 'V', icon: moveIcon },
  { id: 'freehand', word: 'Draw', label: 'Draw a path', key: 'P', icon: drawIcon },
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
 * The tools at the top of the left panel (Figma "Apple look" 419:12226): Move and Draw as one segmented switch, the active
 * one primary purple, the keys V and P in their tooltips; no line; then "Preset paths": Line, Arc, Circle and Spiral tiles
 * with their names under them (no tooltip; each keeps its spoken name, "Arc path"). A click adds that path in the middle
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
            <span key={tool.id} className="dm-tool__slot">
              <button
                id={`dm-tool-${tool.id}`}
                type="button"
                role="radio"
                aria-checked={isActive}
                aria-label={tool.label}
                aria-keyshortcuts={tool.key}
                aria-describedby={`dm-tip-tool-${tool.id}`}
                tabIndex={isActive ? 0 : -1}
                className={`dm-pill dm-tool dm-tool--${tool.id}${isActive ? ' dm-tool--active' : ''}`}
                data-tour={tool.id === 'freehand' ? 'draw' : undefined}
                onClick={() => store.getState().setTool(tool.id)}
                onKeyDown={(e) => onKeyDown(e, index)}
              >
                <img className="dm-pill__icon" src={tool.icon} alt="" width={18} height={18} />
                <span className="dm-tool__label dm-pill__label">{tool.word}</span>
              </button>
              <Tooltip className="dm-tool__tip" id={`dm-tip-tool-${tool.id}`} text={tool.label} keys={tool.key} />
            </span>
          )
        })}
      </div>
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
