import { Fragment } from 'react'
export interface TooltipProps {
  /** Ties the tooltip to its control (`aria-describedby`). */
  id: string
  text: string
  /** A keyboard shortcut, shown dimmer after the text ("⌘Z", "P"); several when there is more than one key for it. */
  keys?: string | readonly string[]
  /** Where it sits and when it shows; set by the control that owns it. */
  className?: string
}

/**
 * The one tooltip (Figma 338:8100, no ghost since 29 Nov): black at 90%, 8 px corners, Inter Medium 12, padding 6 and 10,
 * a shortcut in white at 50%.
 */
export function Tooltip({ id, text, keys, className }: TooltipProps) {
  return (
    <span className={className ? `dm-tip ${className}` : 'dm-tip'} role="tooltip" id={id}>
      <span className="dm-tip__text">{text}</span>
      {/* the space is read out between text and keys; the flex gap draws the 6 px */}
      {(typeof keys === 'string' ? [keys] : keys ?? []).map((k) => (
        <Fragment key={k}>
          {' '}
          <kbd className="dm-tip__keys">{k}</kbd>
        </Fragment>
      ))}
    </span>
  )
}
