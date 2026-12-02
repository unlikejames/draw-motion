import type { MotionObject, ShapeKind } from '../../render/scene'
import { updateObject } from '../../store/objectEdits'
import { useEditorStoreApi } from '../../store/StoreContext'
import circleIcon from '../assets/figma/card-shape-circle.svg'
import squareIcon from '../assets/figma/card-shape-square.svg'
import starIcon from '../assets/figma/card-shape-star.svg'
import triangleIcon from '../assets/figma/card-shape-triangle.svg'
import { CardShell } from './ObjectCard'
import { OnTheSpot } from './LookSections'
import { Swatches } from './Swatches'
import { OUTLINES, OUTLINE_KINDS, outlineIcon } from '../../render/shapes'
import { FillControls } from './FillControls'
import { firstFillColour } from '../../render/fill'

/** The four shapes, in the card's order (Figma 269:2817). */
export const SHAPES: readonly { kind: ShapeKind; name: string; icon: string }[] = [
  { kind: 'square', name: 'Square', icon: squareIcon },
  { kind: 'circle', name: 'Circle', icon: circleIcon },
  { kind: 'star', name: 'Star', icon: starIcon },
  { kind: 'triangle', name: 'Triangle', icon: triangleIcon },
  // the 16 more (James, 2 Dec)
  ...OUTLINE_KINDS.map((kind) => ({ kind, name: OUTLINES[kind].name, icon: outlineIcon(kind) })),
]

/**
 * The Shape card (Figma "AFTER · Shape" 272:2512): the shapes (the chosen one indigo), the colour swatches, Turn with the path,
 * Remove from path. Choosing another shape keeps its spot, size and timing. One undo step per change (R5.1, R5.5).
 */
export function ShapeCard({ object, name }: { object: Extract<MotionObject, { kind: 'shape' }>; name: string }) {
  const store = useEditorStoreApi()
  const edit = (patch: Parameters<typeof updateObject>[1]) => store.getState().edit(updateObject(object.id, patch))
  return (
    <CardShell object={object} name={name}>
      <div className="dm-objcard__group">
        <span id="dm-shape-label" className="dm-objcard__label">
          Shape
        </span>
        <div className="dm-shapegrid" role="radiogroup" aria-labelledby="dm-shape-label">
          {SHAPES.map((s) => (
            <button
              key={s.kind}
              type="button"
              role="radio"
              aria-checked={object.shape === s.kind}
              aria-label={s.name}
              className={object.shape === s.kind ? 'dm-shapepick dm-shapepick--on' : 'dm-shapepick'}
              onClick={() => edit({ shape: s.kind })}
            >
              <img src={s.icon} alt="" width={20} height={20} />
            </button>
          ))}
        </div>
      </div>
      <div className="dm-objcard__group">
        <FillControls name="Shape" value={object.fill} onChange={(fill) => edit({ fill })} colour={<Swatches value={firstFillColour(object.fill)} onPick={(fill) => edit({ fill })} />} />
      </div>
      <OnTheSpot object={object} />
    </CardShell>
  )
}
