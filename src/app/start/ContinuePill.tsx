import { ScenePreview } from '../../editor/ScenePreview'
import type { ImageStore } from '../../render/imageStore'
import type { SavedProject } from '../../store/projectStorage'
import { savedCurrentScene } from '../../store/projectStorage'
import { editedAgo } from './continueInfo'
import { Squircle } from '../../ui/Squircle'

/** The pill's 1 px white 8% edge (400:12643), on its smoothed outline. */
const CPILL_STROKE = { width: 1, color: 'rgb(255 255 255 / 8%)' } as const

/** The picture's box inside the 32 x 32 thumbnail (Figma 361:7553: a Reel is 15 x 26). */
const BOX = 26

/** "Edited 5 min ago" (Figma 361:7568). */
export function editedLine(savedAt: number | undefined, now: number): string | null {
  if (savedAt === undefined) return null
  const words = editedAgo(savedAt, now)
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * The small Continue pill on the right of "Start with a template" (Figma 361:7552; replaces "Pick up where you left off"):
 * the saved scene drawn small, its name, when it was edited, and Continue. Shown only when a project is saved.
 */
export function ContinuePill({ project, images, imageVersion, now, onContinue }: { project: SavedProject; images: ImageStore; imageVersion: number; now: number; onContinue: () => void }) {
  const { scene, name } = savedCurrentScene(project)
  const line = editedLine(project.savedAt, now)
  const k = Math.min(BOX / scene.width, BOX / scene.height)
  const w = Math.max(1, Math.round(scene.width * k * 100) / 100)
  const h = Math.max(1, Math.round(scene.height * k * 100) / 100)
  return (
    <Squircle className="dm-cpill" radius={12} stroke={CPILL_STROKE}>
      <Squircle as="span" className="dm-cpill__thumb" radius={4} aria-hidden="true">
        <span className="dm-cpill__pic" style={{ width: w, height: h }}>
          <ScenePreview scene={scene} width={w} height={h} images={images} version={imageVersion} playing={false} />
        </span>
      </Squircle>
      <span className="dm-cpill__text">
        <span className="dm-cpill__name">{name}</span>
        {line ? <span className="dm-cpill__line">{line}</span> : null}
      </span>
      {/* 400:12660: a 32 px pill, 16.4 in on each side (the pill's label sum), Semi Bold 13 */}
      <button type="button" className="dm-pill dm-cpill__go" aria-label={`Continue ${name}`} onClick={onContinue}>
        <span className="dm-pill__label">Continue</span>
      </button>
    </Squircle>
  )
}
