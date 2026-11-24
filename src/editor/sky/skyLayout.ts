import type { SkyPiece } from './skyPieces'

/** The Figma sky is 1440 wide. */
export const SKY_DESIGN_WIDTH = 1440

/**
 * Where a small sky piece goes in a sky `width` wide (in sky units: CSS pixels inside the scaled sky). It is never stretched:
 * its size is its Figma size at every width. The moon keeps its distance from the right edge, so it stays in the open gap
 * just left of the right panel. Stars, sparkles and bats keep their place relative to the width (their centre at the same
 * share of the sky), so their spacing follows the window.
 */
export function placePiece(piece: Pick<SkyPiece, 'kind' | 'x' | 'y' | 'w' | 'h'>, width: number): { left: number; top: number; width: number; height: number } {
  const left = piece.kind === 'moon' ? width - (SKY_DESIGN_WIDTH - piece.x) : ((piece.x + piece.w / 2) / SKY_DESIGN_WIDTH) * width - piece.w / 2
  return { left, top: piece.y, width: piece.w, height: piece.h }
}

/** The same placement as CSS, so the browser keeps it right while the window is resized (no measuring in script). */
export function pieceStyle(piece: Pick<SkyPiece, 'kind' | 'x' | 'y' | 'w' | 'h'>): { left?: string; right?: string; top: string; width: string; height: string } {
  const size = { top: `${piece.y}px`, width: `${piece.w}px`, height: `${piece.h}px` }
  if (piece.kind === 'moon') return { ...size, right: `${SKY_DESIGN_WIDTH - piece.x - piece.w}px` }
  const share = ((piece.x + piece.w / 2) / SKY_DESIGN_WIDTH) * 100
  return { ...size, left: `calc(${share}% - ${piece.w / 2}px)` }
}
