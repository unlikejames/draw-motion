import type { Fill, LinearGradientFill } from '../../render/fill'
import { SCENE_GRADIENTS, fillCss, firstFillColour, sameFill } from '../../render/fill'
import { NEW_GRADIENT_TO } from '../../store/sceneEdits'
import { PickSwatch } from './ColourRow'
import { Row, Segmented, Stepper } from './Controls'

/** Colour to gradient keeps the colour as its start; gradient to colour keeps the start. */
export function fillOfKind(fill: Fill, kind: 'colour' | 'gradient'): Fill {
  if (kind === 'colour') return firstFillColour(fill)
  if (typeof fill !== 'string') return fill
  return { kind: 'linear', angle: 135, from: fill, to: NEW_GRADIENT_TO }
}

/** The angle kept to 0-345 in steps of 15. */
export const tidyAngle = (angle: number): number => Math.min(345, Math.max(0, Math.round((Number.isFinite(angle) ? angle : 0) / 15) * 15))

/**
 * Colour or Gradient for a shape or a text (James, 2 Dec). Colour shows the card's own colour row (`colour`); Gradient shows
 * the seven ready gradients, the two colours and the angle, like the Scene card's background.
 */
export function FillControls({ name, value, onChange, colour }: { name: string; value: Fill; onChange: (fill: Fill) => void; colour: React.ReactNode }) {
  const g: LinearGradientFill | null = typeof value === 'string' ? null : value
  return (
    <>
      <Segmented
        label={`${name} fill`}
        value={g ? 'gradient' : 'colour'}
        options={[
          { value: 'colour', label: 'Colour' },
          { value: 'gradient', label: 'Gradient' },
        ]}
        onPick={(kind) => onChange(fillOfKind(value, kind))}
      />
      {g ? (
        <>
          <div className="dm-gradswatches" role="radiogroup" aria-label="Gradients">
            {SCENE_GRADIENTS.map((p, i) => {
              const on = sameFill({ ...p, angle: g.angle }, g)
              return (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={`${p.from} to ${p.to}`}
                  className={on ? 'dm-mswatch dm-mswatch--on' : 'dm-mswatch'}
                  style={{ background: fillCss({ ...p, angle: 135 }) }}
                  onClick={() => onChange({ ...p, angle: g.angle })}
                />
              )
            })}
          </div>
          <Row label="Colours">
            <span className="dm-mswatches">
              <PickSwatch label={`${name} start colour`} value={g.from} onChange={(from) => onChange({ ...g, from })} />
              <span aria-hidden="true" className="dm-mpair">
                →
              </span>
              <PickSwatch label={`${name} end colour`} value={g.to} onChange={(to) => onChange({ ...g, to })} />
            </span>
          </Row>
          <Row label="Angle">
            <Stepper wide label={`${name} gradient angle`} value={g.angle} step={15} min={0} max={345} format={(v) => `${v}°`} onChange={(v) => onChange({ ...g, angle: tidyAngle(v) })} />
          </Row>
        </>
      ) : (
        colour
      )}
    </>
  )
}
