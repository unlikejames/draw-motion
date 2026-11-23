import type { ReactNode } from 'react'

interface IconProps {
  size?: number
}

function Svg({ size = 20, children }: IconProps & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  )
}

export const UndoIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
  </Svg>
)

export const RedoIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m15 14 5-5-5-5" />
    <path d="M20 9H10a6 6 0 0 0 0 12h3" />
  </Svg>
)

export const RocketIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9-.8-.8-2.1-.8-2.9-.1Z" />
    <path d="m12 15-3-3a22 22 0 0 1 2-4 12.9 12.9 0 0 1 11-6c0 2.7-.8 7.5-6 11a22 22 0 0 1-4 2Z" />
    <path d="M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0" />
    <path d="M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5" />
  </Svg>
)

export const ChevronDownIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m6 9 6 6 6-6" />
  </Svg>
)

export const SceneSquareIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="3" width="18" height="18" rx="3" />
  </Svg>
)

export const FilmIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="16" rx="2" fill="currentColor" stroke="none" />
    <path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" stroke="#EFE9E1" strokeWidth="1.6" />
  </Svg>
)

export const PlayIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5Z" fill="currentColor" stroke="none" />
  </Svg>
)

export const PauseIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="6" y="4" width="4.5" height="16" rx="1.2" fill="currentColor" stroke="none" />
    <rect x="13.5" y="4" width="4.5" height="16" rx="1.2" fill="currentColor" stroke="none" />
  </Svg>
)

export const CursorIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m4 3 7.5 17.5 2.3-7.2 7.2-2.3Z" fill="currentColor" stroke="none" />
  </Svg>
)

export const FreehandIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15 4.5 19.5 9 9 19.5 4 20l.5-5Z" fill="currentColor" stroke="none" />
    <path d="M3 22c3-1.5 4-1.5 6 0s3 1.5 5 0" />
  </Svg>
)

export const PenIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m14.5 3.5 6 6-3 1-7.5 7.5-5 3 3-5L15.5 9Z" fill="currentColor" stroke="none" />
    <circle cx="10.5" cy="13.5" r="1.6" fill="#1C1917" stroke="none" />
  </Svg>
)

export const SquareShapeIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="4" width="16" height="16" rx="2" fill="currentColor" stroke="none" />
  </Svg>
)

export const CircleShapeIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" fill="currentColor" stroke="none" />
  </Svg>
)

export const StarShapeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9Z" fill="currentColor" stroke="none" />
  </Svg>
)

export const SpiralShapeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 12.5a1 1 0 1 1 1-1 3 3 0 1 1-3.5-3 5.5 5.5 0 1 1 1.5 10.7A8 8 0 1 1 20 11" strokeWidth="2.4" />
  </Svg>
)
