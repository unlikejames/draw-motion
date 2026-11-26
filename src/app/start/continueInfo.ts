import { sizeName } from '../../editor/export/exportJob'
import type { SavedProject } from '../../store/projectStorage'
import { savedCurrentScene } from '../../store/projectStorage'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** "edited just now", "edited 5 min ago", "edited 2 hours ago", "edited yesterday", "edited 3 days ago". */
export function editedAgo(savedAt: number, now: number): string {
  const d = Math.max(0, now - savedAt)
  if (d < MINUTE) return 'edited just now'
  if (d < HOUR) return `edited ${Math.floor(d / MINUTE)} min ago`
  if (d < DAY) {
    const h = Math.floor(d / HOUR)
    return `edited ${h} ${h === 1 ? 'hour' : 'hours'} ago`
  }
  const days = Math.floor(d / DAY)
  return days === 1 ? 'edited yesterday' : `edited ${days} days ago`
}

/** The size in plain words: "Reel 9:16", or the pixels for any other size ("1200 × 800"). */
function sizeWords(w: number, h: number): string {
  const name = sizeName(w, h)
  return name === 'Custom size' ? `${w} × ${h}` : name
}

/**
 * What the "Pick up where you left off" card says (Figma 310:781): the name of the scene that was on the canvas (projects have
 * no name of their own), and "Reel 9:16 · 2 scenes · edited 5 min ago".
 */
export function continueInfo(p: SavedProject, now: number): { name: string; line: string } {
  const current = savedCurrentScene(p)
  const parts = [sizeWords(current.scene.width, current.scene.height), `${p.scenes.length} ${p.scenes.length === 1 ? 'scene' : 'scenes'}`]
  if (p.savedAt !== undefined) parts.push(editedAgo(p.savedAt, now))
  return { name: current.name, line: parts.join(' · ') }
}
