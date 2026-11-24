/**
 * One size for everything around the scene: panels, bars, hint bar, toasts, the zoom box, the sky and the graveyard, their
 * gaps, and the dot grid. 0.9 makes the editor at 100% browser zoom look like James's 90% reference
 * (`docs/figma/reference-browser-zoom-90.png`). Change it here only; the CSS reads it as `--dm-ui-scale`.
 *
 * What it never touches: the scene's real pixels (the canvas draws at the device pixel ratio), the exported video and GIF,
 * and where a click lands in the scene (pointer maths uses the workspace, which is not scaled).
 */
export const UI_SCALE = 0.9

/** The least room (screen pixels) between the scene, with its label, and the panels and bars when it is fitted. */
export const FIT_GAP = 48

/** The chrome sizes from Figma (at scale 1), used to work out the free space for Fit. */
export const CHROME = {
  edge: 10,
  leftPanelWidth: 225,
  rightColumnWidth: 320,
  topBarHeight: 68,
  bottomBarHeight: 100,
  /** Above the wooden bar while a path is selected: 12 gap + 54 sub-tool bar + 8 gap + 27 tooltip (Figma 11). */
  subToolStack: 12 + 54 + 8 + 27,
  /** Under the scene: 18 gap + 30 hint bar (Figma 07 and 11). */
  hintStack: 18 + 30,
} as const

/** Room between the hint bar and the sub-tool tooltip when the window is short. */
export const HINT_TO_TOOLS_GAP = 12

/** The biggest the scene is drawn on Fit: Figma's 658 px wide for a 1920 px scene, times the UI scale. */
export function fitMaxScale(scale = UI_SCALE): number {
  return (658 / 1920) * scale
}

/**
 * Where Fit may put the scene: the window minus the scaled chrome and `FIT_GAP` on every side. Left and right use the wider
 * side, so the scene stays centred under the top bar (as in Figma).
 */
export function fitInsets(scale = UI_SCALE): { top: number; bottom: number; side: number } {
  const e = CHROME.edge
  return {
    top: (e + CHROME.topBarHeight) * scale + FIT_GAP,
    // at least 48 to the wooden bar, and room for the hint bar under the scene above the sub-tool bar and its tooltip
    bottom: Math.max((e + CHROME.bottomBarHeight) * scale + FIT_GAP, (e + CHROME.bottomBarHeight + CHROME.subToolStack + CHROME.hintStack) * scale + HINT_TO_TOOLS_GAP),
    side: (e + Math.max(CHROME.leftPanelWidth, CHROME.rightColumnWidth)) * scale + FIT_GAP,
  }
}

/** Extra room for each side of a click area inside the scaled chrome, so a 44 px target is still 44 px on screen. */
export function hitExtra(scale = UI_SCALE): number {
  return 22 * (1 / scale - 1)
}

/** The CSS variables the editor root sets from these numbers. */
export function uiScaleStyle(scale = UI_SCALE): Record<string, string> {
  const insets = fitInsets(scale)
  return {
    '--dm-ui-scale': String(scale),
    '--dm-hit-extra': `${hitExtra(scale)}px`,
    '--dm-fit-top': `${insets.top}px`,
    '--dm-fit-bottom': `${insets.bottom}px`,
    '--dm-fit-side': `${insets.side}px`,
  }
}
