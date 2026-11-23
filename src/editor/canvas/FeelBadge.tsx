import type { Feel } from '../../engine'
import { FEEL_INFO } from '../feelInfo'

/** The small "Feel: Bounce" tag at the top right of the scene. */
export function FeelBadge({ feel }: { feel: Feel }) {
  return <div className="dm-feel-badge">Feel: {FEEL_INFO[feel].label}</div>
}
