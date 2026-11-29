/**
 * The start screen never scrolls (James, 2026-11-27): everything fits in the window at once, with the start screen's own
 * graveyard at the bottom (Figma 333:6305: a 30 px ground strip plus two small groups at the far edges; the middle is clear).
 * The design is 1440 x 831 (Figma 360:7525, "Describe it"): a window of that size shows it exactly. On a shorter window it
 * shrinks in this order: first the gaps between the sections (down to a quarter), then everything else together (banner,
 * text and template tiles, down to about 150 px). On a taller window nothing grows; the Figma block is centred and the
 * graveyard stays at the very bottom. The template row never reaches the edge groups. The Continue pill sits in the heading
 * row, so a saved project does not change the heights. Plain functions.
 */

/** The design frame's height (Figma 360:7525). */
export const DESIGN_HEIGHT = 831

/** The ground strip along the bottom (Figma 333:6307): full width, 30 px, never scaled. */
export const GROUND = 30

/** The two edge groups (Figma 333:6308 left, 333:6356 right), drawn at their Figma size in the bottom corners. */
export const EDGE_GROUPS = { left: { width: 157, height: 120 }, right: { width: 170, height: 172 } }

/** The parts of the page that do not shrink with the gaps, in Figma pixels. */
export const FIXED = {
  logo: 51,
  band: 276, // the Hero band with the prompt box (360:7632)
  headRow: 47, // "Start with a template" (20 high) centred in a row as high as the Continue pill (361:7552)
  tile: 188,
  names: 22, // the name under a tile (400:12550; no length line since 28 Nov)
  // the card is one Figma frame, 188 x 222 with 12 between the tile and its name (400:12544), and the cards sit 41 under
  // the heading's text (434.9 + 20 to 495.9): these two never shrink (James, 29 Nov FIX-LIST 01)
  tileToNames: 12,
  underHeading: 27.5, // the pill keeps 28 clear above the tiles (41 from the heading's text)
}

/** The gaps, in Figma pixels. */
export const GAPS = {
  aboveLogo: 33.5,
  aroundLogo: 21, // the top row is 72 high for a 51 px logo
  aboveBand: 21.4,
  aboveMain: 4, // the band ends at y 403, the templates frame starts at 407
  aboveHeading: 14.5, // 28 to the heading's text, less the pill's 13.5 above it
  aboveGround: 83.1, // the names end at y 718 (400:12519); the ground starts at 801
}

/** The template row (Figma 360:7741) is this wide. */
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

const FIXED_SUM = Object.values(FIXED).reduce((s, v) => s + v, 0)
const GAPS_SUM = Object.values(GAPS).reduce((s, v) => s + v, 0)

/** How the start screen fits a window of `width` x `height`. */
export function startLayout(width: number, height: number): StartLayout {
  const room = Math.max(1, height - GROUND)
  // the template row stays clear of the two edge groups
  const widest = Math.min(1, Math.max(0.1, (width - 2 * EDGE_GROUPS.right.width) / ROW_WIDTH))
  const block = FIXED_SUM + GAPS_SUM
  let gap = 1
  let scale = 1
  if (block > room) {
    if (FIXED_SUM + MIN_GAP_SHARE * GAPS_SUM <= room) gap = (room - FIXED_SUM) / GAPS_SUM
    else {
      gap = MIN_GAP_SHARE
      scale = room / (FIXED_SUM + MIN_GAP_SHARE * GAPS_SUM)
    }
  }
  scale = Math.min(scale, widest)
  const used = scale * (FIXED_SUM + gap * GAPS_SUM)
  // a tall window: the Figma block is centred in the room above the ground
  const offset = used < room && gap === 1 ? Math.max(0, (room - Math.max(used, DESIGN_HEIGHT - GROUND)) / 2) : 0
  return { gap, scale, offset }
}

/** The block's height on screen (logo top to the ground), including the offset. */
export function blockHeight(layout: StartLayout): number {
  return layout.offset + layout.scale * (FIXED_SUM + layout.gap * GAPS_SUM)
}
