import { useState } from 'react'
import { TemplateTile } from '../../editor/TemplateTile'
import type { ImageStore } from '../../render/imageStore'
import type { SavedProject } from '../../store/projectStorage'
import { savedCurrentScene } from '../../store/projectStorage'
import { prefersReducedMotion } from '../../editor/ScenePreview'
import { editedLine } from './ContinuePill'

/** The project's name: its first scene's ("New this week" from a template), or Untitled for a plain "Scene 1". */
export function projectName(project: SavedProject): string {
  const name = project.scenes[0]?.name?.trim() ?? ''
  return !name || /^Scene \d+$/.test(name) ? 'Untitled' : name
}

/**
 * A project kept in this browser (James, 2 Dec; Figma 559:12129): the scene that was on the canvas in a tile like the
 * templates', still until pointed at, its name and when it was edited. A click opens it where it was left.
 */
export function ProjectCard({ project, images, imageVersion, now, onOpen }: { project: SavedProject; images: ImageStore; imageVersion: number; now: number; onOpen: () => void }) {
  const [active, setActive] = useState(false)
  const { scene } = savedCurrentScene(project)
  const name = projectName(project)
  const line = editedLine(project.savedAt, now)
  return (
    <li className="dm-tcard dm-pcard">
      <button
        type="button"
        className="dm-tcard__button"
        aria-label={line ? `${name}, ${line.toLowerCase()}` : name}
        onClick={onOpen}
        onPointerEnter={() => setActive(true)}
        onPointerLeave={() => setActive(false)}
        onFocus={() => setActive(true)}
        onBlur={() => setActive(false)}
      >
        <TemplateTile size={{ width: scene.width, height: scene.height }} scene={scene} images={images} version={imageVersion} playing={active && !prefersReducedMotion()} state={active ? 'hover' : 'idle'} />
        <span className="dm-tcard__text">
          <span className="dm-tcard__name">{name}</span>
          {line ? <span className="dm-pcard__line">{line}</span> : null}
        </span>
      </button>
    </li>
  )
}
