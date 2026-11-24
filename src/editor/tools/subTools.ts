import addPointIcon from '../assets/figma/subtool-add-point.svg'
import pausePointIcon from '../assets/figma/subtool-pause-point.svg'
import removePointIcon from '../assets/figma/subtool-remove-point.svg'
import type { SubToolId } from '../../store/editorStore'

/** One button of the sub-tool bar. The bar shows this list; adding an entry adds a button (no change to the bar). */
export interface SubToolDefinition {
  id: SubToolId
  label: string
  /** Exported from Figma (137:2557, 137:2563, 137:2569). */
  icon: string
  /** The tooltip above the button while it is on (Figma 137:2574, no key badge). */
  tooltip: string
  /** True when it only works on a path with editable points. */
  needsPoints: boolean
}

/** The sub-tools of a selected path (Figma 11 "Selected path — sub-tools"), in Figma's order. */
export const SUB_TOOLS: readonly SubToolDefinition[] = [
  { id: 'addPoint', label: 'Add point', icon: addPointIcon, tooltip: 'Click to add a point', needsPoints: true },
  { id: 'removePoint', label: 'Remove point', icon: removePointIcon, tooltip: 'Click a point to remove it', needsPoints: true },
  { id: 'pausePoint', label: 'Pause point', icon: pausePointIcon, tooltip: 'Click a point on the path to pause there', needsPoints: false },
]

/** The tooltip of a disabled sub-tool. */
export const NEEDS_POINTS_TIP = 'This path has no points to edit'
