import { SIZE_MENU } from './SizeMenu'
import type { SizeChoice } from './DescribeBox'
import { sizeLabel } from './DescribeBox'

/**
 * The size row of the start screen when the AI setup is off (AI_ENABLED): the three formats and "Custom size…" as one row of
 * pills under the title, one radio group. Picking a format sets the size for the templates; Custom size… opens the same window as
 * the size menu did.
 */
export function SizePicker({ size, onSize, onCustom }: { size: SizeChoice; onSize: (choice: SizeChoice) => void; onCustom: () => void }) {
  return (
    <div className="dm-sizepicker" role="radiogroup" aria-label="Size">
      {SIZE_MENU.map((o) => {
        const on = size.kind === 'format' && size.id === o.id
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} className={on ? 'dm-pill dm-sizepicker__pill dm-sizepicker__pill--on' : 'dm-pill dm-sizepicker__pill'} onClick={() => onSize({ kind: 'format', id: o.id })}>
            <img className="dm-pill__icon" src={o.icon} alt="" width={16} height={16} />
            <span className="dm-pill__label">{o.label}</span>
          </button>
        )
      })}
      <button type="button" role="radio" aria-checked={size.kind === 'custom'} className={size.kind === 'custom' ? 'dm-pill dm-sizepicker__pill dm-sizepicker__pill--on' : 'dm-pill dm-sizepicker__pill'} onClick={onCustom}>
        <span className="dm-pill__label">{size.kind === 'custom' ? sizeLabel(size) : 'Custom size…'}</span>
      </button>
    </div>
  )
}
