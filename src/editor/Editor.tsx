import graveyard from './assets/graveyard.svg'
import { BottomBar } from './BottomBar'
import { LeftPanel } from './LeftPanel'
import { TopBar } from './TopBar'
import { PreviewCanvas } from './canvas/PreviewCanvas'
import type { LoadImages } from './canvas/PreviewCanvas'
import { RightPanel } from './panels/RightPanel'
import { useKeyboard } from './useKeyboard'

/**
 * The editor screen, laid out as in Figma frame 02 (1440 x 1024): Tools and Motion Stack at the left,
 * the top bar at the top centre, the scene in the middle, the panels at the right, the wooden bar at the bottom.
 */
export function Editor({ loadImages }: { loadImages?: LoadImages }) {
  useKeyboard()
  return (
    <div className="dm-editor">
      <div className="dm-grid" aria-hidden="true" />
      <img className="dm-graveyard" src={graveyard} alt="" aria-hidden="true" />
      <LeftPanel />
      <TopBar />
      <main className="dm-editor__stage" aria-label="Scene">
        <PreviewCanvas loadImages={loadImages} />
      </main>
      <RightPanel />
      <BottomBar />
    </div>
  )
}
