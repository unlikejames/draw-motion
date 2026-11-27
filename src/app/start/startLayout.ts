/**
 * The start screen never scrolls (James, 2026-11-27): everything fits in the window at once, with the start screen's own
 * graveyard at the bottom (Figma 333:6305: a 30 px ground strip plus two small groups at the far edges; the middle is clear).
 * The design is 1440 x 831 (Figma 310:598): a window of that size shows it exactly. On a shorter window it shrinks in this
 * order: first the gaps between the sections (down to a quarter), then everything else together (banner, text and template
 * tiles, down to about 150 px). On a taller window nothing grows; the Figma block is centred and the graveyard stays at the
 * very bottom. The template row never reaches the edge groups. Plain functions.
 */

/** The design frame's height (Figma 310:598). */
export const DESIGN_HEIGHT = 831

/** The ground strip along the bottom (Figma 333:6307): full width, 30 px, never scaled. */
export const GROUND = 30

/** The two edge groups (Figma 333:6308 left, 333:6356 right), drawn at their Figma size in the bottom corners. */
export const EDGE_GROUPS = { left: { width: 157, height: 120 }, right: { width: 170, height: 172 } }

/** The parts of the page that do not shrink with the gaps, in Figma pixels. */
export const FIXED = {
  logo: 51,
  band: 186,
  continueRow: 20 + 84, // the heading and the card
  heading: 20,
  tile: 188,
  names: 39, // the name and the length line under a tile
}

/** The gaps, in Figma pixels. */
export const GAPS = {
  aboveLogo: 33.5,
  aroundLogo: 21, // the top row is 72 high for a 51 px logo
  aboveBand: 21.4,
  aboveMain: 35.1, // the Continue row starts at y 348
  continueInside: 12, // between "Pick up where you left off" and its card
  continueToTemplates: 10,
  aboveHeading: 28,
  underHeading: 14,
  tileToNames: 12,
  aboveGround: 26, // the names end at y 775; the ground starts at 801
}

/** The template row (Figma 307:24671) is this wide. */
export const ROW_WIDTH = 1004

/** The gaps never go below this share of their Figma size. */
export const MIN_GAP_SHARE = 0.25

export interface StartLayout {
  /** Every gap is its Figma size times this (MIN_GAP_SHARE to 1). */
  gap: number
  /** Everything above the ground (banner, text, tiles and the gaps) is drawn at this size (1 = Figma). */
  scale: number
  /** Room added above the logo on a tall window, in screen pixels, so the Figma block is centred. */
  offset: number
}

function sums(withContinue: boolean) {
  const fixed = FIXED.logo + FIXED.band + (withContinue ? FIXED.continueRow : 0) + FIXED.heading + FIXED.tile + FIXED.names
  const gaps = Object.entries(GAPS).reduce((s, [k, v]) => s + (withContinue || (k !== 'continueInside' && k !== 'continueToTemplates') ? v : 0), 0)
  return { fixed, gaps }
}

/** How the start screen fits a window of `width` x `height`. */
export function startLayout(width: number, height: number, withContinue: boolean): StartLayout {
  const room = Math.max(1, height - GROUND)
  // the template row stays clear of the two edge groups
  const widest = Math.min(1, Math.max(0.1, (width - 2 * EDGE_GROUPS.right.width) / ROW_WIDTH))
  const { fixed, gaps } = sums(withContinue)
  const block = fixed + gaps
  const figmaBlock = DESIGN_HEIGHT - GROUND
  let gap = 1
  let scale = 1
  if (block > room) {
    if (fixed + MIN_GAP_SHARE * gaps <= room) gap = (room - fixed) / gaps
    else {
      gap = MIN_GAP_SHARE
      scale = room / (fixed + MIN_GAP_SHARE * gaps)
    }
  }
  scale = Math.min(scale, widest)
  const used = scale * (fixed + gap * gaps)
  // a tall window: the Figma block (with or without the Continue row) is centred in the room above the ground
  const offset = used < room && gap === 1 ? Math.max(0, (room - Math.max(used, figmaBlock)) / 2) : 0
  return { gap, scale, offset }
}

/** The block's height on screen (logo top to the ground), including the offset. */
export function blockHeight(layout: StartLayout, withContinue: boolean): number {
  const { fixed, gaps } = sums(withContinue)
  return layout.offset + layout.scale * (fixed + layout.gap * gaps)
}
