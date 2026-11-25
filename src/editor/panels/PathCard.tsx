import { useMemo } from 'react'
import { objectsOnPath } from '../../render/scene'
import { pathName, setSpeed } from '../../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { Slider } from '../../ui'
import { figma } from '../figma'
import { COMING_SOON } from '../TopBar'
import moreDown from '../assets/figma/more-chevron-down.svg'
import moreUp from '../assets/figma/more-chevron-up.svg'
import pauseBadgeOn from '../assets/figma/pause-badge-on.svg'
import { FeelSection } from './FeelCard'
import { MoreOptions } from './MotionPanel'
import { ObjectTile } from './ObjectTile'
import { objectNames } from '../objectLabel'

export const MORE_OPTIONS_SUMMARY = 'Spacing, smoothness, direction, loop'
/** The "Add a pause" button while pause mode is on (Figma 278:9897). */
export const PAUSE_MODE_LABEL = 'Pick a spot on the path'

/**
 * The Path panel (Figma 262:2171, 262:3967): one panel about the selected path, in place of the old Path, Feel and Motion
 * cards. Header: the path's name only (James, 2026-11-25: the Objects grid shows what is on it). Visible: Objects, Feel, Speed and "Add a pause" (Figma 278:6218; pause mode 278:8060). The rest sits in "More options", closed
 * at first (262:4060 open); open or closed is kept for the whole project.
 */
export function PathPanel({ pathId }: { pathId: string }) {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const open = useEditor((s) => s.moreOptionsOpen)
  const pauseMode = useEditor((s) => s.subTool === 'pausePoint')
  const hidden = useEditor((s) => s.hiddenPathIds.has(pathId))
  const index = scene.paths.findIndex((p) => p.id === pathId)
  const path = scene.paths[index]
  const objects = useMemo(() => objectsOnPath(scene, pathId), [scene, pathId])
  const names = useMemo(() => objectNames(scene.objects), [scene.objects])
  if (!path) return null

  return (
    <section className="dm-panel dm-pathpanel" aria-labelledby="dm-path-title">
      <div className="dm-pathpanel__header">
        <h2 id="dm-path-title" className="dm-pathpanel__title">
          {pathName(path, index)}
        </h2>
      </div>

      <section className="dm-section" aria-labelledby="dm-objects-title">
        <h3 id="dm-objects-title" className="dm-section__label">
          Objects
        </h3>
        <div className="dm-tray">
          <ul className="dm-tray__list" aria-label="Add an object, and the objects on this path">
            {[
              { label: 'Image', icon: figma.plus.image },
              { label: 'Shape', icon: figma.plus.shape },
              { label: 'Text', icon: figma.plus.text },
            ].map((add) => (
              <li key={add.label}>
                <button type="button" className="dm-tile dm-tile--add" aria-disabled="true" title={COMING_SOON}>
                  <img src={add.icon} alt="" width={24} height={24} />
                  {add.label}
                </button>
              </li>
            ))}
            {objects.map((object) => (
              <ObjectTile key={object.id} object={object} name={names.get(object.id)} />
            ))}
          </ul>
        </div>
      </section>

      <FeelSection pathId={pathId} />

      <div className="dm-section">
        <Slider
          label="Speed"
          value={path.motion.speed}
          min={0}
          max={100}
          hideValue
          format={(v) => `${Math.round(v)} percent`}
          onChange={(v) => store.getState().edit(setSpeed(pathId, v))}
          onGestureStart={() => store.getState().beginGesture()}
          onGestureEnd={() => store.getState().endGesture()}
        />
      </div>

      <button
        type="button"
        className={pauseMode ? 'dm-add-pause dm-add-pause--on' : 'dm-add-pause'}
        aria-pressed={pauseMode}
        disabled={hidden}
        onClick={() => store.getState().setSubTool('pausePoint')}
      >
        <img src={pauseMode ? pauseBadgeOn : figma.pause.badge} alt="" width={22} height={22} />
        {pauseMode ? PAUSE_MODE_LABEL : 'Add a pause'}
      </button>

      <div className="dm-pathpanel__divider" aria-hidden="true" />

      <button type="button" className="dm-more" aria-expanded={open} aria-controls="dm-more-options" onClick={() => store.getState().setMoreOptionsOpen(!open)}>
        <span className="dm-more__text">
          <span className="dm-more__title">More options</span>
          <span className="dm-more__summary">{MORE_OPTIONS_SUMMARY}</span>
        </span>
        <img src={open ? moreUp : moreDown} alt="" width={20} height={20} />
      </button>
      {open ? <MoreOptions pathId={pathId} /> : null}
    </section>
  )
}
