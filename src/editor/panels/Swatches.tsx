import customColour from '../assets/figma/card-custom-colour.svg'

/** The colour swatches of the Shape and Text cards (Figma 269:2832), in order. Custom colour comes last (task 10b). */
export const SWATCHES: readonly { name: string; value: string }[] = [
  { name: 'White', value: '#FFFFFF' },
  { name: 'Black', value: '#000000' },
  { name: 'Blue', value: '#6366F1' },
  { name: 'Golden Yellow', value: '#F59E0B' },
  { name: 'Pink', value: '#D946EF' },
  { name: 'Green', value: '#22C55E' },
]

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** The swatch row (269:2833): 36 x 36, 8 px corners, the chosen one ringed in white. One undo step per pick. */
export function Swatches({ value, onPick, label = 'Color' }: { value: string; onPick: (colour: string) => void; label?: string }) {
  return (
    <div className="dm-objcard__group">
      <span id="dm-swatch-label" className="dm-objcard__label">
        {label}
      </span>
      <div className="dm-swatches" role="radiogroup" aria-labelledby="dm-swatch-label">
        {SWATCHES.map((s) => {
          const on = same(s.value, value)
          return (
            <button
              key={s.name}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={s.name}
              className={on ? 'dm-swatch dm-swatch--on' : 'dm-swatch'}
              data-colour={s.name}
              onClick={() => onPick(s.value)}
            >
              <span className="dm-swatch__fill" style={{ background: s.value }} />
            </button>
          )
        })}
        {/* The Custom colour picker is Spec 4 task 10b; until then the swatch shows but does nothing. */}
        <button type="button" className="dm-swatch dm-swatch--custom" aria-label="Custom colour" aria-disabled="true" title="Coming soon">
          <img src={customColour} alt="" width={36} height={36} />
        </button>
      </div>
    </div>
  )
}
