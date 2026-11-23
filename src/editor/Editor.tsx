import { useCallback, useRef } from 'react'
import graveyard from './assets/graveyard.svg'
import { BottomBar } from './BottomBar'
import { LeftPanel } from './LeftPanel'
import { TopBar } from './TopBar'
import { PreviewCanvas } from './canvas/PreviewCanvas'
import type { LoadImages, ViewReport } from './canvas/PreviewCanvas'
import { gridValues } from './canvas/view'
import { RightPanel } from './panels/RightPanel'
import { useKeyboard } from './useKeyboard'

/**
 * The editor screen, laid out as in Figma frame 02 (1440 x 1024): Tools and Motion Stack at the left,
 * the top bar at the top centre, the scene in the middle, the panels at the right, the wooden bar at the bottom.
 * Every panel and bar sits 10px from the window edge. Only the scene and the dot grid's positions zoom and move.
 */
export function Editor({ loadImages }: { loadImages?: LoadImages }) {
  useKeyboard()
  const gridRef = useRef<HTMLDivElement>(null)

  // The dot grid follows the workspace view: its spacing and positions zoom and move, the 2px dots do not.
  const onViewChange = useCallback((report: ViewReport) => {
    const grid = gridRef.current
    if (!grid) return
    const g = gridValues(report.view, report.fit)
    grid.style.setProperty('--dm-grid-z', String(g.zoom))
    grid.style.setProperty('--dm-grid-px', `${g.x}px`)
    grid.style.setProperty('--dm-grid-py', `${g.y}px`)
  }, [])

  return (
    <div className="dm-editor">
      <div className="dm-grid" ref={gridRef} aria-hidden="true" />
      <img className="dm-graveyard" src={graveyard} alt="" aria-hidden="true" />
      <main className="dm-main" aria-label="Scene">
        <PreviewCanvas loadImages={loadImages} onViewChange={onViewChange} />
      </main>
      <LeftPanel />
      <TopBar />
      <RightPanel />
      <BottomBar />
    </div>
  )
}
