import { MotionStack } from './MotionStack'
import { ToolsPanel } from './ToolsPanel'

/** The left panel: Tools above the Motion Stack. */
export function LeftPanel() {
  return (
    <aside className="dm-panel dm-left" aria-label="Tools and paths">
      <ToolsPanel />
      <hr className="dm-divider" />
      <MotionStack />
    </aside>
  )
}
