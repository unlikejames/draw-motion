import { ScenePreview } from '../../editor/ScenePreview'
import type { ImageStore } from '../../render/imageStore'
import type { SavedProject } from '../../store/projectStorage'
import { savedCurrentScene } from '../../store/projectStorage'
import { continueInfo } from './continueInfo'

/** The picture's box inside the 64 x 64 thumbnail (Figma 310:769: a Reel is 29.3 x 52). */
const BOX = 52

/**
 * "Pick up where you left off" (Figma v8 310:765): the autosaved project's scene drawn small, its name, size, scene count and
 * edited time, and Continue, which reopens it. Shown only when a project is saved.
 */
export function ContinueCard({ project, images, imageVersion, now, onContinue }: { project: SavedProject; images: ImageStore; imageVersion: number; now: number; onContinue: () => void }) {
  const { scene } = savedCurrentScene(project)
  const info = continueInfo(project, now)
  const k = Math.min(BOX / scene.width, BOX / scene.height)
  const w = Math.max(1, Math.round(scene.width * k * 100) / 100)
  const h = Math.max(1, Math.round(scene.height * k * 100) / 100)
  return (
    <section className="dm-start__continue" aria-labelledby="dm-start-continue">
      <h2 id="dm-start-continue" className="dm-start__heading">
        Pick up where you left off
      </h2>
      <div className="dm-start__continue-card">
        <span className="dm-start__continue-thumb" aria-hidden="true">
          <span className="dm-start__continue-pic" style={{ width: w, height: h }}>
            <ScenePreview scene={scene} width={w} height={h} images={images} version={imageVersion} playing={false} />
          </span>
        </span>
        <span className="dm-start__continue-text">
          <span className="dm-start__continue-name">{info.name}</span>
          <span className="dm-start__continue-line">{info.line}</span>
        </span>
        <button type="button" className="dm-start__continue-go" aria-label={`Continue ${info.name}`} onClick={onContinue}>
          Continue
        </button>
      </div>
    </section>
  )
}
