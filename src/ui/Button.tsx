import type { ReactNode } from 'react'

export interface ButtonProps {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'secondary' | 'danger'
  disabled?: boolean
}

/** A plain button with a focus ring and a 44px minimum size (see ui.css). */
export function Button({ children, onClick, variant = 'secondary', disabled = false }: ButtonProps) {
  return (
    <button type="button" className={`dm-button dm-button--${variant}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}
