import { useEditor, useEditorStoreApi } from '../store/StoreContext'
import { NEEDS_POINTS_TIP, SUB_TOOLS } from './tools/subTools'
import type { SubToolDefinition } from './tools/subTools'

/**
 * The sub-tool bar (Figma 11, 137:2556): a dark pill just above the wooden bar, shown while a path is selected and nothing is
 * being drawn. It reads its buttons from `list` (SUB_TOOLS by default). The one that is on is orange (design.md) with its
 * tooltip above it (137:2574); pressing it again turns it off.
 */
export function SubToolBar({ list = SUB_TOOLS }: { list?: readonly SubToolDefinition[] }) {
  const store = useEditorStoreApi()
  const active = useEditor((s) => s.subTool)
  const show = useEditor((s) => s.tool === 'move' && s.draft === null && s.selectedPathId !== null && !s.hiddenPathIds.has(s.selectedPathId))
  const hasPoints = useEditor((s) => !!s.document.paths.find((p) => p.id === s.selectedPathId)?.source)
  if (!show) return null
  return (
    <div className="dm-subtoolbar" role="toolbar" aria-label="Path tools">
      {list.map((tool) => {
        const disabled = tool.needsPoints && !hasPoints
        const on = active === tool.id && !disabled
        return (
          <div key={tool.id} className="dm-subtool__slot">
            {on ? (
              <div className="dm-subtool__tip" role="tooltip" id={`dm-subtool-tip-${tool.id}`}>
                {tool.tooltip}
              </div>
            ) : null}
            <button
              type="button"
              className={on ? 'dm-subtool dm-subtool--on' : 'dm-subtool'}
              aria-label={tool.label}
              aria-pressed={on}
              aria-disabled={disabled || undefined}
              aria-describedby={on ? `dm-subtool-tip-${tool.id}` : undefined}
              title={disabled ? NEEDS_POINTS_TIP : tool.tooltip}
              onClick={() => {
                if (!disabled) store.getState().setSubTool(tool.id)
              }}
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
