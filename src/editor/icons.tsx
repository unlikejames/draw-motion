/**
 * The only icon not exported from Figma: the Pause symbol on the round Play button.
 * Figma shows the Play triangle only, so Pause has no picture to export. Listed in docs/VISUAL_CHECK.md.
 */
export function PauseIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <rect x="6" y="4.5" width="4.2" height="15" rx="1.2" fill="#FFFFFF" />
      <rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2" fill="#FFFFFF" />
    </svg>
  )
}
