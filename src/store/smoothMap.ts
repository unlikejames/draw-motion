import { MAX_SMOOTHNESS } from '../engine'

/** The Smoothness slider runs 0-100. It maps in a straight line to smoothness 0 up to the engine's maximum. */
export function sliderToSmoothness(position: number): number {
  if (!Number.isFinite(position)) return 0
  const clamped = Math.min(100, Math.max(0, position))
  return (clamped / 100) * MAX_SMOOTHNESS
}

export function smoothnessToSlider(smoothness: number): number {
  if (!Number.isFinite(smoothness)) return 0
  const clamped = Math.min(MAX_SMOOTHNESS, Math.max(0, smoothness))
  return (clamped / MAX_SMOOTHNESS) * 100
}
