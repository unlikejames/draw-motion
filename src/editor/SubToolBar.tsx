import { useEditor, useEditorStoreApi } from '../store/StoreContext'
import { SUB_TOOLS } from './tools/subTools'
import type { SubToolDefinition } from './tools/subTools'

/**
 * The sub-tool bar (Figma 11, 137:2556): a dark pill just above the wooden bar, shown while a path is selected and nothing is
 * being drawn. It reads its buttons from `list` (SUB_TOOLS by default: Pause point only). The one that is on is orange
 * (design.md); pressing it again turns it off. Its tooltip (137:2574), centred above it, shows only while the pointer is on
 * the button or it has keyboard focus (James, 2026-11-25).
 */
export function SubToolBar({ list = SUB_TOOLS }: { list?: readonly SubToolDefinition[] }) {
  const store = useEditorStoreApi()
  const active = useEditor((s) => s.subTool)
  const show = useEditor((s) => s.tool === 'move' && s.draft === null && s.selectedPathId !== null && !s.hiddenPathIds.has(s.selectedPathId))
  if (!show) return null
  return (
    <div className="dm-subtoolbar" role="toolbar" aria-label="Path tools">
      {list.map((tool) => {
        const on = active === tool.id
        return (
          <div key={tool.id} className="dm-subtool__slot">
            <div className="dm-subtool__tip" role="tooltip" id={`dm-subtool-tip-${tool.id}`}>
              {tool.tooltip}
            </div>
            <button
              type="button"
              className={on ? 'dm-subtool dm-subtool--on' : 'dm-subtool'}
              aria-label={tool.label}
              aria-pressed={on}
              aria-describedby={`dm-subtool-tip-${tool.id}`}
              onClick={() => store.getState().setSubTool(tool.id)}
            >
              <img src={tool.icon} alt="" width={24} height={24} />
              {tool.label}
            </button>
          </div>
        )
      })}
    </div>
  )
}
