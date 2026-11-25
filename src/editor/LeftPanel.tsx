import { MotionStack } from './MotionStack'
import { ToolsPanel } from './ToolsPanel'

/** The left panel (Figma 271:2605): the tools and ready-made paths, a line, then the Paths list. */
export function LeftPanel() {
  return (
    <aside className="dm-panel dm-left" aria-label="Tools and paths">
      <ToolsPanel />
      <hr className="dm-divider" />
      <MotionStack />
    </aside>
  )
}
