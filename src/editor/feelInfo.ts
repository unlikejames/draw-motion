import type { Feel } from '../engine'

/** The four feels in the order the Feel card shows them. */
export const FEEL_ORDER: readonly Feel[] = ['glide', 'bounce', 'zip', 'steady']

export const FEEL_INFO: Record<Feel, { label: string; description: string }> = {
  glide: { label: 'Glide', description: 'Eases in and out' },
  bounce: { label: 'Bounce', description: 'Overshoots, settles' },
  zip: { label: 'Zip', description: 'Fast start, soft stop' },
  steady: { label: 'Steady', description: 'Same speed all the way' },
}
