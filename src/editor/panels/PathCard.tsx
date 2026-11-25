import { useMemo } from 'react'
import { cycleLengthMs } from '../../engine'
import type { Path } from '../../engine'
import { objectsOnPath } from '../../render/scene'
import type { MotionObject } from '../../render/scene'
import { setSpeed } from '../../store/documentEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { Slider } from '../../ui'
import { figma } from '../figma'
import { COMING_SOON } from '../TopBar'
import moreDown from '../assets/figma/more-chevron-down.svg'
import moreUp from '../assets/figma/more-chevron-up.svg'
import { FeelSection } from './FeelCard'
import { MoreOptions } from './MotionPanel'
import { ObjectTile } from './ObjectTile'
import { objectNames } from '../objectLabel'

export const MORE_OPTIONS_SUMMARY = 'Spacing, smoothness, direction, loop'

/** "6 s", "2.5 s": one lap of the path, the longest of its objects (they can have their own pauses). */
export function playsFor(path: Path, objects: readonly MotionObject[]): string {
  const ms = objects.length === 0 ? cycleLengthMs(path) : Math.max(...objects.map((o) => cycleLengthMs(path, o.id)))
  return `${Math.round(ms / 100) / 10} s`
}

/** "3 objects · plays for 6 s"; "1 object"; "No objects yet". */
export function pathSummary(path: Path, objects: readonly MotionObject[]): string {
  const count = objects.length === 0 ? 'No objects yet' : `${objects.length} object${objects.length === 1 ? '' : 's'}`
  return `${count} · plays for ${playsFor(path, objects)}`
}

/**
 * The Path panel (Figma 262:2171, 262:3967): one panel about the selected path, in place of the old Path, Feel and Motion
 * cards. Header: the path's name and a summary. Visible: Objects, Feel and Speed. The rest sits in "More options", closed
 * at first (262:4060 open); open or closed is kept for the whole project.
 */
export function PathPanel({ pathId }: { pathId: string }) {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const open = useEditor((s) => s.moreOptionsOpen)
  const index = scene.paths.findIndex((p) => p.id === pathId)
  const path = scene.paths[index]
  const objects = useMemo(() => objectsOnPath(scene, pathId), [scene, pathId])
  const names = useMemo(() => objectNames(scene.objects), [scene.objects])
  if (!path) return null

  return (
    <section className="dm-panel dm-pathpanel" aria-labelledby="dm-path-title">
      <div className="dm-pathpanel__header">
        <h2 id="dm-path-title" className="dm-pathpanel__title">
          Path {index + 1}
        </h2>
        <p className="dm-pathpanel__summary">{pathSummary(path, objects)}</p>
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
