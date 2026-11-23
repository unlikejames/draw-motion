export interface ToggleProps {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}

/** An on/off switch. Screen readers hear it as a switch with its state. */
export function Toggle({ label, checked, onChange }: ToggleProps) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="dm-toggle" onClick={() => onChange(!checked)}>
      <span className="dm-toggle__dot" aria-hidden="true" />
      {label}
    </button>
  )
}
