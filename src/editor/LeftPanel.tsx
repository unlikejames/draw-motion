import { ToolsPanel } from './ToolsPanel'

/** The left panel: Tools above the Motion Stack (the stack comes in a later task). */
export function LeftPanel() {
  return (
    <aside className="dm-panel dm-left" aria-label="Tools and paths">
      <ToolsPanel />
    </aside>
  )
}
