import ghost from './assets/tooltip-ghost.svg'

export interface TooltipProps {
  /** Ties the tooltip to its control (`aria-describedby`). */
  id: string
  text: string
  /** A keyboard shortcut, shown dimmer after the text ("⌘Z", "P"). */
  keys?: string
  /** Where it sits and when it shows; set by the control that owns it. */
  className?: string
}

/**
 * The one tooltip (James, 2026-11-27; Figma "Ghost tooltips" 338:8100): black at 90%, 8 px corners, Inter Medium 12,
 * the text 40 px in, a shortcut in white at 50%, and the small ghost without its pen (outline #070707) peeking out above
 * the top-left corner.
 */
export function Tooltip({ id, text, keys, className }: TooltipProps) {
  return (
    <span className={className ? `dm-tip ${className}` : 'dm-tip'} role="tooltip" id={id}>
      <img className="dm-tip__ghost" src={ghost} alt="" width={33.26} height={32.57} aria-hidden="true" />
      <span className="dm-tip__text">{text}</span>
      {/* the space is read out between text and keys; the flex gap draws the 6 px */}
      {keys ? ' ' : null}
      {keys ? <kbd className="dm-tip__keys">{keys}</kbd> : null}
    </span>
  )
}
