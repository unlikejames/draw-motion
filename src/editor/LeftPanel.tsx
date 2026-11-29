import logo from './assets/logo-editor.svg'
import { MotionStack } from './MotionStack'
import { ToolsPanel } from './ToolsPanel'
import { Tooltip } from '../ui/Tooltip'
import { Squircle } from '../ui/Squircle'

/** The words on the logo's tooltip, and its spoken name (Figma 314:9445). */
export const HOME_TIP = 'Back to start screen'

/**
 * The left panel (Figma 314:5615, "Frame 8" 315:25425): a grey tab holding the Draw Motion logo on top (the ghost and
 * "DrawMotion", exported with the words as outlines), and under it the dark panel with the tools and ready-made paths, a
 * line, then the Paths list (271:2605). The logo goes straight back to the start screen (R11.4); autosave keeps the work.
 */
export function LeftPanel({ onHome }: { onHome?: () => void }) {
  return (
    <div className="dm-left">
      {/* the grey tab's fill, on the smoothed 28 px outline; a layer of its own so the logo tooltip is never clipped */}
      <Squircle as="span" className="dm-left__bg" aria-hidden="true" />
      <div className="dm-left__home">
        {onHome ? (
          <span className="dm-home__slot">
            <button type="button" className="dm-home" aria-label={HOME_TIP} aria-describedby="dm-tip-home" onClick={onHome}>
              <img src={logo} alt="" width={133} height={34} draggable={false} />
            </button>
            <Tooltip className="dm-home__tip" id="dm-tip-home" text={HOME_TIP} />
          </span>
        ) : (
          <img className="dm-home__logo" src={logo} alt="Draw Motion" width={133} height={34} draggable={false} />
        )}
      </div>
      <Squircle as="aside" className="dm-panel dm-left__panel" aria-label="Tools and paths">
        <ToolsPanel />
        <MotionStack />
      </Squircle>
    </div>
  )
}
