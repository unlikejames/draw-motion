import { fillCss } from '../../render/fill'
import { sceneSeconds } from '../../store/lookEdits'
import {
  MAX_SCENE_SECONDS,
  MIN_SCENE_SECONDS,
  SCENE_SECONDS_STEP,
  firstColour,
  sceneLoops,
  setBackgroundColour,
  setBackgroundKind,
  setDuration,
  setGradientAngle,
  setSceneLoop,
} from '../../store/sceneEdits'
import { useEditor, useEditorStoreApi } from '../../store/StoreContext'
import { Squircle } from '../../ui/Squircle'
import sparkle from '../assets/figma/ai-sparkle.svg'
import switchOn from '../assets/figma/card-switch-on.svg'
import { figma } from '../figma'
import { PickSwatch } from './ColourRow'
import { Row, Segmented, Stepper } from './Controls'

/**
 * The Scene card (docs/design/manual-controls.md, Figma 465:11612), shown with nothing selected: how long it plays, Loop, the
 * background (a colour, or two colours and an angle) and "Change it with AI". Each change is one undo step.
 */
export function SceneCard({ onEditWithAI }: { onEditWithAI?: () => void }) {
  const store = useEditorStoreApi()
  const scene = useEditor((s) => s.document)
  const name = useEditor((s) => s.scenes.find((x) => x.id === s.currentSceneId)?.name ?? 'Scene 1')
  const edit = store.getState().edit
  const bg = scene.background
  const gradient = typeof bg === 'string' ? null : bg
  const loops = sceneLoops(scene)
  const seconds = Math.min(MAX_SCENE_SECONDS, Math.max(MIN_SCENE_SECONDS, sceneSeconds(scene)))
  return (
    <Squircle as="section" className="dm-panel dm-scenecard" aria-labelledby="dm-scene-title">
      <div className="dm-objcard__head">
        <h2 id="dm-scene-title" className="dm-objcard__title">
          {name}
        </h2>
      </div>
      <div className="dm-objcard__content">
        <Row label="Plays for">
          <Stepper
            label="Scene length"
            value={seconds}
            step={SCENE_SECONDS_STEP}
            min={MIN_SCENE_SECONDS}
            max={MAX_SCENE_SECONDS}
            format={(v) => `${v.toFixed(1)}s`}
            onChange={(v) => edit(setDuration(v))}
          />
        </Row>
        <Row label="Loop">
          <button type="button" role="switch" aria-checked={loops} aria-label="Loop" className="dm-switch dm-objcard__toggle" onClick={() => edit(setSceneLoop(!loops))}>
            <img src={loops ? switchOn : figma.motion.switchOff} alt="" width={40} height={24} />
          </button>
        </Row>
        <div className="dm-objcard__group">
          <Row label="Background">
            <Segmented
              label="Background"
              value={gradient ? 'gradient' : 'colour'}
              options={[
                { value: 'colour', label: 'Colour' },
                { value: 'gradient', label: 'Gradient' },
              ]}
              onPick={(kind) => edit(setBackgroundKind(kind))}
            />
          </Row>
          <Row label={gradient ? 'Colours' : 'Colour'}>
            <span className="dm-mswatches">
              <PickSwatch label="Background colour" value={firstColour(bg)} onChange={(c) => edit(setBackgroundColour('from', c))} />
              {gradient ? (
                <>
                  <span aria-hidden="true" className="dm-mpair">
                    →
                  </span>
                  <PickSwatch label="Background end colour" value={gradient.to} onChange={(c) => edit(setBackgroundColour('to', c))} />
                </>
              ) : null}
            </span>
          </Row>
          {gradient ? (
            <>
              <span className="dm-scenecard__preview" style={{ background: fillCss(gradient) }} aria-hidden="true" />
              <Row label="Angle">
                <Stepper label="Angle" value={gradient.angle} step={15} min={0} max={345} format={(v) => `${v}°`} onChange={(v) => edit(setGradientAngle(v))} />
              </Row>
            </>
          ) : null}
        </div>
        {onEditWithAI ? (
          <button type="button" className="dm-pill dm-scenecard__ai" style={{ '--h': '40px' } as React.CSSProperties} onClick={onEditWithAI}>
            <img className="dm-pill__icon" src={sparkle} alt="" width={16} height={16} />
            <span className="dm-pill__label">Change it with AI</span>
          </button>
        ) : null}
      </div>
    </Squircle>
  )
}
