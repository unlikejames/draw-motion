import pausePointIcon from '../assets/figma/subtool-pause-point.svg'
import type { SubToolId } from '../../store/editorStore'

/** One button of the sub-tool bar. The bar shows this list; adding an entry adds a button (no change to the bar). */
export interface SubToolDefinition {
  id: SubToolId
  label: string
  /** Exported from Figma (137:2569). */
  icon: string
  /** The tooltip centred above the button while it is on (Figma 137:2574, no key badge). */
  tooltip: string
}

/**
 * The sub-tools of a selected path (Figma 11, 137:2556): only Pause point. Paths have no editable points any more
 * (James, 2026-11-25), so Add point and Remove point are gone.
 */
export const SUB_TOOLS: readonly SubToolDefinition[] = [{ id: 'pausePoint', label: 'Pause point', icon: pausePointIcon, tooltip: 'Click a point on the path to pause there' }]
