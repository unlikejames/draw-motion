# Visual check against Figma

Rule (steering design.md, "Figma is the source of truth"): every UI value comes from the Figma node, icons are exported from Figma, and every UI task ends with a side-by-side screenshot at 1440 x 1024 and at about 1430 x 757. This file lists what was compared, what was fixed, and every intentional difference.

## Status
- 2026-11-23: done at 1440 x 1024 and 1430 x 757. Screenshots: `docs/figma/build-1440x1024.png` and `docs/figma/build-1430x757.png`, next to the Figma frames 02 (18:2127), 08 (88:598) and 11 (137:598). To repeat: run `npm run dev`, open `/visual-check.html?w=1440&h=1024` (or `w=1430&h=757`) and take a full-page screenshot. The harness page shows the editor in a window of that exact size.

## Where each value came from
| Part | Figma node |
|---|---|
| Left panel, Tools, Motion Stack rows | 60:5820, 25:1186, 153:5153 |
| Top bar | 26:1194 (and instance 137:2042) |
| Bottom bar and web reels | 50:1793 |
| Scene label and scene | 18:3610, 18:3613 (658 x 370 = a 1920 x 1080 scene at 0.3427) |
| Path card | 33:1802 |
| Feel card and feel chip | 88:2375, 88:2523 |
| Pause point card | 137:2578 |
| Motion panel | 33:1888 |
| Danger button | 33:1915 |
All pictures are in `src/editor/assets/figma/` and listed in `src/editor/figma.ts`. `src/editor/figmaValues.test.ts` checks the main numbers in the stylesheet.

## Fixed after James's review (frame 02 and frame 08)
| # | What was wrong | Fix |
|---|---|---|
| 1 | Tool icons were drawn by me | All seven icons (and the icon variants for each active tool) exported from Figma. Chosen tool is the Figma pill: full width, 6px 8px padding, 1px border (Move white and black, Freehand indigo with #4F46E5, Pen #F26B1D with #B45309), 36px rows with 8px gaps, shadow from the button style |
| 2 | Motion Stack rows | Row height 48 (8 + 32 + 8), 16px side padding, 12px gaps, handle dots, the drawing is 116 x 32, a 3px black round line stretched to fill the box, eye icon 20 x 28 from Figma |
| 3 | Top bar | Rebuilt from 26:1194 with exported icons. Undo and Redo keep the #EFE9E1 look when nothing can be undone (only 45% opacity). Export is the Figma indigo button and is not dimmed |
| 4 | Canvas | The scene is white. It is now a Wide (1920 x 1080) scene so it has Figma's 658 x 370 proportions. It never draws larger than that and shrinks to fit between the top bar and the wooden bar. The stage is centred on the page like Figma. Label has the film icon, 12px medium |
| 5 | Right panel | Cards rebuilt from their nodes: 12px padding, 1px #1C1917 border, 20px corners, 12px between cards, titles Inter 800 or 700 at 18px, tiles 66px, slider bar 8px with an 18px knob, Feel tiles, Pause rows and stepper, Motion drawer |
| 6 | Wooden bar | Uses the Figma log, twigs and reel pictures at the Figma positions instead of my downsized textures |

## Fixed in the second round (edges, font, rows, reels)
| # | What | Fix |
|---|---|---|
| 7 | Edge distance | James moved every edge element in Figma to exactly 10px from the window edge (frames 02, 08, 11). Left panel (10,10), right column (x 1110, 10px from the right), top bar (y 10), wooden bar (y 914, 10px from the bottom). The app now uses 10px at every window size |
| 8 | Font | Inter was not loaded, so text was a little narrower than Figma. Inter now ships with the project (`@fontsource-variable/inter`, no network) |
| 9 | Selected row | Frame 11 (137:2041): white row with a 2px #6366F1 border (the row grows 48 to 52px, as in Figma) |
| 10 | Hidden row | Changed again by James: a hidden row keeps its normal colour; only the drawing goes to 15% and the eye-closed icon shows (Figma frame 11 had a lighter row; James's later instruction wins). Hiding now hides the whole layer on the canvas and in the export |
| 11 | Scene position | The scene block is centred on the page and sits at 391,311 (label at 391,288) at 1440 x 1024, like Figma; at 1430 x 757 it keeps 72px under the top bar and 100px above the wooden bar |
| 12 | Wooden bar: only the web turns | Each reel is two layers. The wood (hollow, ring, twig) never moves; the web and the small web inside it turn (Figma assets). Test: `reelSpin.test.tsx` |
| 13 | Wooden bar: ease in and out | Pause: the webs coast to a stop in about a second (speed eases with a 0.2 s time constant). Play: they ease back up. With reduced motion on, nothing turns (code and stylesheet). Tests: `reelSpin.test.tsx` (ease, frame-rate independence, coast then stop, restart, reduced motion) |

## Fixed in the third round (James's later notes)
| # | What | Fix |
|---|---|---|
| 14 | Undo and Redo colours | Figma 182:17929: default #EFE9E1, hover #A7A19D, pressed #857F7B, black icons |
| 15 | Eye ring | No pressed ring on the eye and no other outline or border on Motion Stack rows or their buttons. Only the 2px indigo border on the selected row. Keyboard focus uses `:focus-visible` only |
| 16 | Hide a layer | Hides line, pause markers and objects; left out of the export (see DECISIONS) |
| 17 | Feel badge | Removed from the canvas; the Feel card shows the feel. The Figma chip 88:2523 is not built |
| 18 | Dot grid | Figma "Dot grid" (85:599): 2px round #5E5E5E dots every 32px, first one 12px from the top left, behind everything, not in the scene or the export. Screenshot: `docs/figma/build-1440x1024.png` |

## Fixed in the fourth round
| # | What | Fix |
|---|---|---|
| 19 | Top bar spacing (Top Bar instance 137:2042) | The divider took 24px of width by accident, so the gap before it was bigger than the gap after it. It now takes no width, as in Figma. Measured with `/visual-check.html?w=1440&h=1024&measure=1`: Undo and Redo group ends at 99, divider at 121, Export group at 143 (22px each side), divider centre y = 44 = the bar's centre |
| 20 | Path card (36:1627) | Header "Path" with "Show line" and its switch on the right; the Image and Shape tiles come first, then the objects in train order |
| 21 | Motion Stack drag handle | The four dots are a button: drag to reorder (drop line), or Alt/Option + Up/Down. Layer order: the top row draws on top |

## Fixed in the fifth round
| # | What | Fix |
|---|---|---|
| 22 | Zoom and pan (task 20) | The workspace fills the window behind the panels. At fit the scene is exactly where Figma has it (391, 311, 658 x 370 at 1440 x 1024). Zoom 10% to 800% around the pointer; panels, bars, dots, line widths, markers and click targets keep their size. Screenshot at 47%: `docs/figma/build-zoomed-47.png` |

## Fixed in the sixth round
| # | What | Fix |
|---|---|---|
| 23 | Replace overlay (193:18316 on tile 36:1634) | Overlay 50% #15121E, radius 8, padding 10; button 16px, radius 2, #3730A3 with a 1px #6366F1 border, white Inter Medium 11px, #4F46E5 under the pointer; remove mark stays on top. Screenshot with the pointer on the button: `docs/figma/build-replace-overlay.png` |

## Fixed in the seventh round: night sky and shooting stars
| # | What | Fix |
|---|---|---|
| 24 | Night sky (haunted), 200:624 | The exported picture is pinned to the top, full width, 280px high, between the dot grid and the graveyard in the page, so it is behind every panel, the top bar and the scene. Decoration only (`aria-hidden`), never in an export. Build next to Figma frame 02: `docs/figma/build-sky-1440x1024.png` and `docs/figma/02-editor-with-sky.png` (clouds, moon, stars and bats match) |
| 25 | Shooting star, 202:598 and note 202:940 | Starts on the top edge and flies left and down at 35 degrees (240px), 0.8 s, eases out; the tail grows in over the first third, the whole star fades out over the last third. First star at once, then starts 7 s, 5 s, 7 s, 5 s apart. Start point changes each time along the top edge and is picked from the open gaps so the whole flight stays in open sky (not over a panel, the top bar or the scene). Off for reduced motion; waits while the tab is hidden |

## Intentional differences (the rule asks for each to be listed)
| Where | Figma | Build | Why |
|---|---|---|---|
| Hidden and selected together | Not designed | White row with the indigo border (selected wins), the drawing faded | Pick one; tell me if Figma should have a state for it |
| Zoom level and Fit button (bottom left) | Not designed | A small dark pill with the level and a Fit button | Needed to show and reset the zoom. **Ask James** whether Figma should get it |
| Replace overlay on shapes and words | Figma shows it on a picture tile only | Not shown on shape and word tiles | There is no picture to swap; changing a colour or a word will live in the object's own card |
| Shooting star at full strength | The Figma picture sits at 25% opacity (a still display) | The star flies at full strength (the picture's own head 90% and tail 70%) and fades out | A star at 25% would be almost invisible while it moves |
| Shooting star tail | "Tail fades in" | The tail is revealed from the head backwards while the whole star fades in strength | The exported picture is one piece; a reveal avoids drawing a second tail by hand |
| Every small control | Drawn 16 to 40px | Drawn at the Figma size, with an invisible click area of at least 44 x 44 around it | Design rule: 44px minimum target. The picture does not change |
| Pause button on the round Play button | Only the Play triangle exists | A white Pause symbol drawn by me (`icons.tsx`) | Nothing to export. **Ask James** whether Figma should get a Pause variant |
| Focus ring | Not designed | White 2px ring with an indigo halo on every control | Design rule: visible focus ring |
| Undo and Redo when disabled | Not designed | Same buttons at 45% opacity | James asked for a subtle disabled look |
| Export, scene picker, Create new scene, shapes, Image and Shape tiles, tile remove marks | Active controls | Look exactly like Figma, say "Coming soon" in a tooltip and do nothing | Out of scope for Spec 2 |
| Pen colour | design.md said #F97316 | Figma's #F26B1D with #B45309 border (design.md updated) | Figma wins |
| Sample scene | Figma shows a sneaker photo, a bat and pumpkins | The dev scene's picture, star and the word SALE | Dev data was the agreed starting point |
| Motion Stack drawings | One fixed squiggle for every row | The real path of each row, stretched to the same 116 x 32 box | The row should show its own path |
| Feel chip on the scene (frame 08) | A "Feel: Bounce" chip | Not shown | James removed it (the Feel card shows the feel) |
| Ghost trail behind moving objects | Faded copies | Not built | Agreed earlier (changes the shared render and export) |
| Right column when a Pause card is open | Fits in 1024 | Scrolls inside the column if the window is too short (757) | No room otherwise |

## Still open
- Reordering by the drag handle (task 19) is added after this check.

## Known small difference
- Top bar width: 414.2px in the build against 416px in Figma at 1440 x 1024. The 1.8px comes from the width of the words "Export" and "Scene 1" (Figma's text boxes are a little wider than the browser draws Inter). Positions of the divider and the groups match.

Shooting star, 35 degrees (note 202:940, preview frame 202:937 saved as `docs/figma/shooting-star-figma-202-937.png`): a single star lasts 0.8 s, so a still of the running page rarely catches it. `docs/figma/shooting-star-35deg-1440x1024.svg` draws 14 sample flights from the real code over the 1440 layout (panels, top bar, scene); every flight stays in the open sky. `docs/figma/build-sky-1440x1024.png` is the sky between stars.

## Spec 3 round 1: Tools panel without Pen, hint bar, toasts (2026-11-24)
| # | Figma | Build |
|---|---|---|
| 30 | Left Panel in frame 07 (85:3865): Move, Freehand, the four shapes, divider, Motion Stack; no Pen | Pen removed. Shapes now at y 197 and "Motion Stack" at y 284, as in Figma. Screenshot `docs/figma/build-tools-no-pen.png` |
| 31 | Hint bar (85:4150): white, 10px corners, 7 x 12 padding, 13px Inter Medium, 18px under the scene | Built as `HintBar`, placed 18px under the scene at any zoom, centred on it. Shows only for a selected path with editable points (07) or the Pause point sub-tool (11). The sample paths have no editable points, so the harness page shows no hint until a path is drawn |

Intentional differences:
| What | Figma | Build | Why |
|---|---|---|---|
| Toasts | No frame | Red (#FCA5A5 on #7F1D1D, Figma's danger colours) or white, hint-bar look, 92px from the top, close x with a 44px target | James asked for the toasts from the prototype; there is no Figma frame yet |
| Text tile and Direction control | Shown in frames 07 and 11 | Not built | Planned for Spec 4 |
| Pen icon files | — | `tool-pen-*.svg` and `tool-freehand-when-pen.svg` are no longer used but still in `src/editor/assets/figma/` | Files are not deleted without asking James |
| Freehand in the browser (1280 x 657 window) | — | A drag in the scene adds a fitted path on top of the Motion Stack, selected, tool back to Move; the Shift hint toast shows the first time; the Figma 07 hint bar shows under the scene. Screenshot `docs/figma/build-freehand-first-line.png` | Checked by hand with the browser tool |
| Hint bar in a narrow window | 718px wide under a 658px scene at 1440 | At 1280 wide the scene is 576px and the hint bar runs under the right panel | Left as is for now; re-checked at 1440 x 1024 and 1430 x 757 in task 14 |

## UI scale 0.9 (2026-11-24): 100% browser zoom now looks like James's 90% view
Reference: `docs/figma/reference-browser-zoom-90.png` (James, about 1277 x 728 CSS px at 90%). Measured with `/visual-check.html?w=1440&h=900&measure=1` (`&zoom=0.9` acts like browser zoom; numbers are screen pixels of the 1440 x 900 window).

| Part | 100% before | 90% browser zoom | 100% with UI scale 0.9 |
|---|---|---|---|
| Top bar | x 512.9, y 10, 414.2 x 68 | x 533.5, y 9, 373 x 61.5 | x 533.5, y 9, 373 x 61.5 |
| Undo button | 40 x 40 | 36 x 36 | 36 x 36 |
| Export button | 106.3 x 42 | 95.8 x 38 | 95.8 x 38 |
| Left panel | x 10, y 10, 225 x 469 | x 9, y 9, 202.5 x 420.6 | x 9, y 9, 202.5 x 420.6 |
| Right column | x 1110, y 10, 320 x 662 | x 1143, y 9, 288 x 597 | x 1143, y 9, 288 x 610 (one more pause row in the sample) |
| Bottom bar | x 482, y 790, 476 x 100 | x 505.8, y 801, 428.4 x 90 | x 505.8, y 801, 428.4 x 90 |
| Zoom box | x 10, y 846, 104 x 44 | x 9, y 851, 93.6 x 39.6 | x 9, y 851, 98 x 39.6 (the 44px Fit target) |
| Edge gaps | 10 | 9 | 9 |
| Scene after Fit | x 391, 652.8 x 367.2 (34%) | x 423.9, 592.2 x 333.1 (34% of a smaller window) | x 423.9, 592.2 x 333.1 (30.84%) |
| Room around the scene | label 148 px under the top bar | — | 188 px to the top bar, 212 to the left panel, 127 to the right column, 188 to the bottom bar (at least 48 at every size) |

Screenshots: `build-ui-scale-1280x720.png`, `build-ui-scale-1440x900.png`, `build-ui-scale-1920x1080.png`, and `compare-ui-scale-vs-90-reference.png` (James's 90% reference next to the build at 100% in a window of the same shape, 1444 x 823). The panels, bars, art and grid match; only the sample scene differs (the moving objects are at another moment, and the reference shows a pause point on another path).

Click areas: `&targets=1` lists every control's click area on screen. At 1440 x 900 with the scale on, all 39 visible controls are at least 44 x 44 (the 40th, the hidden file picker of Replace, is not a click target).

Not changed: the canvas is not scaled (it draws at the device pixel ratio, so it stays sharp), the pause markers and the drawing layer are not scaled (clicks land where the pointer is), and the export code does not know about the UI scale.

## Spec 3 task 9: shape buttons (2026-11-24)
| What | Figma | Build | Why |
|---|---|---|---|
| Shape buttons | #EFE9E1, 8px padding, 10px corners, 24px icon (85:3865) | Same; now clickable with a tooltip "Add a square path" and so on | — |
| Hover and pressed | No separate state in Figma | #A7A19D and #857F7B, the undo and redo colours from design.md | A button needs a visible hover |
| Row drawing of a shape | Figma rows only show wide lines | A shape (ends close together: square, circle, star, spiral) keeps its proportions, centred; a line still fills the box | A stretched star or spiral is hard to recognise. Screenshot `docs/figma/build-shape-rows.png` |
| Move box (task 10) | Figma 10: thin dashed indigo box about 6px outside the line | Dashed 1px indigo box 8px outside the path, white square corner handle (10px, indigo border) at the bottom-right; cursor "move" inside, resize cursor on the corner. Screenshot `docs/figma/build-move-box.png` (a square moved by dragging) | The 8px gap keeps the corner handle off a square's own corner point |

## Motion Stack: lift and move (James's prototype, 2026-11-24)
| What | Prototype | Build | Why |
|---|---|---|---|
| Lifted copy | Fixed, top layer, scale 1.04, rotate -2deg, shadow 0 14px 28px / 22%, 0 4px 8px / 10% | Same, but shadow 0 14px 28px / 55%, 0 4px 8px / 30% | At the prototype's strength the shadow almost vanished on the #1C1917 panel and the #404040 page |
| Slot | Rows slide to open a slot | Rows slide 150 ms ease-out; the dragged row's own place becomes the empty slot (the old indigo drop line is gone) | — |
| Release | Snapped | The copy settles into the slot in 180 ms ease-out (scale and tilt back to normal, shadow fades); the order changes at once | James asked for a short settle |
| Reduced motion | — | No tilt, scale, slide or settle; the copy just follows the pointer | design.md: respect reduced motion |
Screenshot mid-drag: `docs/figma/build-stack-lift-mid-drag.png` (the harness page's `&demo=lift` grabs the first row and holds it).
## Night sky: only the clouds stretch (2026-11-24)
Before: `night-sky.svg` had `preserveAspectRatio="none"`, so at any width other than 1440 (in sky units) the moon, stars, sparkles and bats were squashed or widened.
After: the clouds are their own picture (`night-sky-clouds.svg`, may stretch sideways); the moon, 14 stars, 3 sparkles and 2 bats are drawn one by one at their Figma size (`skyPieces.ts`, made by `scripts/split-night-sky.mjs`). The moon keeps its Figma distance from the right edge, so it stays in the open gap left of the right panel; the others keep their share of the width.

| Window | Moon on screen | Gap to the right column |
|---|---|---|
| 1280 x 720 | 86.8 x 90.4 | 62 px |
| 1440 x 900 | 86.8 x 90.4 | 62 px |
| 1920 x 1080 | 86.8 x 90.4 | 62 px |
(86.8 x 90.4 = Figma's 96.5 x 100.5 at the 0.9 UI scale.) Screenshots: `build-moon-1280.png`, `build-moon-1440.png`, `build-moon-1920.png`.

## Spec 3 task 11: editing points (Figma 07, 2026-11-24)
| What | Figma | Build |
|---|---|---|
| Point | "Anchor" 85:4126: 10 x 10, white, 1.5px #6366F1 border | Same |
| Selected point | "Anchor (selected)" 85:4127: filled #6366F1 | Same |
| Handles | "Handles" 85:4122: 1px #6366F1 line, circles r 4, white, 1.5px #6366F1 | Same, only on the selected point |
| Hint bar | 85:4150 | Same text, 18px under the scene |
Screenshot `docs/figma/build-edit-points.png` (a circle path, top point selected).

Intentional difference: a point's click area is 16 px (8 px around its centre), not 44 px. Points can sit a few pixels apart; a 44 px area would make the neighbour unclickable. Every point can also be reached with Tab and moved with the arrow keys.

## Spec 3 task 12: sub-tool bar (Figma 11, 2026-11-24)
| What | Figma | Build |
|---|---|---|
| Bar | 137:2556: #1C1917, 14px corners, 6px padding, 4px gap, panel shadow, 12px above the wooden bar, centred | Same (at the 0.9 UI scale) |
| Buttons | 12 x 9 padding, 8px gap, 24px icon, 13px Inter Semi Bold, white 85% | Same; icons exported from Figma (`subtool-*.svg`) |
| Tooltip | 137:2574: white, 8px corners, 6 x 10 padding, 12px Inter Medium, 8px above the bar, no key badge | Same, centred on the button that is on |
| Ghost "+" | 85:4130: 18px white circle, 1.5px indigo ring and plus | Same picture (`add-point-hover.svg`) |
Screenshot `docs/figma/build-subtools-pause-1440x1024.png` (Pause point on, the Figma 11 hint under the scene).

Intentional differences:
| What | Figma | Build | Why |
|---|---|---|---|
| Sub-tool that is on | No active colour in frame 11 | Orange #F97316, white text | design.md: "The active sub-tool is orange #F97316" |
| Add and Remove point on a path with no editable points (the sample paths) | — | Dimmed, with the tooltip "This path has no points to edit" | Those paths were not drawn in the editor |

## Spec 3 task 14: final check (2026-11-24)
| Screen | Build screenshot | Result |
|---|---|---|
| 07 Selected path, editing points | `build-07-editing-points-1440x1024.png` | Points, handles, box and the Figma 07 hint match. The sub-tool bar also shows (James: it shows whenever a path is selected; Figma 07 does not draw it) |
| 11 Selected path, sub-tools, pause point | `build-11-subtools-pause-1440x1024.png`, `build-11-subtools-pause-1430x757.png` | Bar, orange Pause point, tooltip, Figma 11 hint and the Pause point card match |
| Tools panel (25:1186) | `build-tools-no-pen.png` | Move, Freehand and the four shapes; no Pen |

Found and fixed in this check:
- At 1430 x 757 the hint bar under the scene ran into the sub-tool tooltip. Fit now keeps room under the scene for the hint bar above the sub-tool bar and its tooltip (`uiScale.ts`, `fitInsets`). At 1440 x 1024 nothing changes.
- A Pause point added by a click was unselected at once: the click ended on the new marker, and the workspace's old click handler cleared the selection. The handler is gone (the drawing surface already clears the selection on an empty press). Test added.

Not built from these frames (Spec 4): the Text tile, the Direction control, the Image card.

Update 2026-11-24: the Figma 07 hint bar is gone (James hid it on screen 07). Only the Pause point hint (Figma 11) is left. The screenshots `build-07-editing-points-1440x1024.png` and `build-edit-points.png` were taken before and still show it.

Update 2026-11-24: the Pause point hint (Figma 11) is gone too; there are no hint bars. The Spec 3 screenshots of frames 07 and 11 were taken before and still show them.

## Move box: objects scale with the path, and rotate (2026-11-25)
| What | Figma | Build |
|---|---|---|
| Resize | — | The bottom-right handle scales the path and its objects by the same factor (never below 8 scene units). Screenshot `docs/figma/build-resize-objects.png` (Path 1 made smaller: shoe, star and SALE are smaller too) |
| Rotate | Figma's own rotate: a zone just outside each corner | A ring up to 14.4 px (16 x the 0.9 UI scale) outside each of the four corners shows a rotate cursor; on the bottom-right handle it stays the resize cursor. The box turns with the path. Screenshot `docs/figma/build-rotate-path.png` (Path 1 turned 30 degrees) |

Intentional difference: the rotate cursor is a small curved arrow drawn in code (`ROTATE_CURSOR` in `MoveLayer.tsx`). CSS has no rotate cursor and the Figma file has none to export.

## Simpler paths and pause points (2026-11-25)
| What | Figma | Build |
|---|---|---|
| Sub-tool bar | 137:2556: one "Pause point" button, tooltip 137:2574 centred above | Same; the label is white as in Figma (was 85%). Screenshots `docs/figma/build-pause-marker-1440x1024.png`, `docs/figma/build-pause-1430x757.png`, Figma `docs/figma/11-pause-point-2026-11-25.png` |
| Pause marker | 260:5790: 30 px disc #6366F1, 2.5 px white rim, 3 x 12 bars; Selected #1E1B4B, no ring; Hover adds a 16 px x at 24, 0 of the 40 px frame | Disc drawn on the canvas with those numbers (rim was 2 px, bars 3.5 px; fixed); the x is the exported `marker-remove-x.svg` at +12, -12 from the centre |
| Seconds box | 137:2589: #292524, 1 px #57534e border, 6 px corners, 20 px bold number, 13 px "sec" | Same, the number is a text field |
| Tool rows | 25:1186: Move and Freehand are full width in every state | Same |

Intentional differences: the marker's x also shows on keyboard focus (so it can be reached without a mouse); the x and the seconds box have 44 px click areas; the bars have square corners (Figma rounds them by 1 px, too small to see at 12 px).

## One panel about one thing (2026-11-25, Figma page 262:598)
| What | Figma | Build |
|---|---|---|
| Path panel | 262:3967: 12 px padding, 16 px between sections, 8 px under 14 px #A8A29E labels, 66 px tiles, #36312C divider, "More options" 14/12 px with a 20 px chevron | Same. Screenshot `docs/figma/build-path-panel-more-1440x1024.png` (More options open, next to 262:4060) |
| More options | 262:4060: Spacing, Smoothness, Direction segmented (#404040, 3 px padding, 8 px corners; Forward #6366F1), Loop / Back and forth, Show line while editing | Same (the "Never shows in your video" line was added, then removed by James on 2026-11-25) |
| Pause popover | 262:6583: 274 wide, 12 px padding, 10 px gap, #36312C border, 14 px corners, shadow 0 10 24 35%; stepper 248 wide; pointer 262:6601 | Same. `docs/figma/build-pause-popover-1440x1024.png` |
| Each object | 263:3877: 298 wide; rows 272 wide #292524, 8 px corners; 28 px buttons, 56 x 28 value | Same, plus the hint James asked for. `docs/figma/build-pause-each-object-1440x1024.png` |

Intentional differences: the header summary and the two hints are shown although some Figma frames hide them (James asked for them); the 28 px steppers, the link rows and the back arrow have 44 px click areas.

## Selection box (2026-11-25, Figma 03 18:5177-18:5181)
| What | Figma | Build |
|---|---|---|
| Box | Rounded rectangle, 1.5 px #6B3FD8, 6 px corners | Same (was dashed indigo, 1 px). `docs/figma/build-selection-box-1440x1024.png` |
| Handles | Four 9 x 9, #17121F fill, 1.5 px #6B3FD8, 2 px corners, centred on the corners | Same (was one white 10 px handle) |

Intentional difference: only the bottom-right handle resizes (James kept the old behaviour); the other three show where the corners are and sit inside the rotate zone.

## Simpler left panel (2026-11-25, Figma 271:2605, 273:5764)
| What | Figma | Build |
|---|---|---|
| Panel | 240 wide, 12 padding, 14 between parts, #1C1917, 20 px corners | Same (was 225, 24 apart). `docs/figma/build-left-panel-1440x1024.png` |
| Tool rows | 216 x 40, 12 px sides, 10 px gap, 15 px medium; active #6B3FD8; key 12 px, 70% white on the active row, #A8A29E otherwise | Same |
| Ready-made | 12 px #A8A29E line, four 45 px high #EFE9E1 buttons 12 apart | Same, plus tooltips on hover or focus |
| Paths rows | 48 high, 6/10 sides, 8 gap; 44 x 32 picture, line #17121F (#6B3FD8 selected); hover #3C3835; selected 28% purple with a 1.5 px #8B6CF0 outline; hidden picture 40%, name 50% | Same |
| Empty | Mesh picture card, sticker at 10, -33, "No paths yet" 14 px bold, text box #EFE9E1 | Same (the mesh picture is scaled down to 480 px to keep the app small) |

Intentional differences: the drag dots and eye also show on keyboard focus; the rename field (no Figma frame) is a 28 px box with the #8B6CF0 line.

## Pause popover in one step (2026-11-25, Figma 276:2511)
| What | Figma | Build |
|---|---|---|
| List | 298 wide; "All objects" row (14 px semibold) with the small stepper; 1 px 10% white divider 272 wide; rows 272 wide #292524 | Same. `docs/figma/build-pause-one-step-1440x1024.png` |
| One object | The 248 px stepper only, popover 274 wide | Same |
| Different times | "–" in the value box, no unit | Same |

## Canvas: corners, lines, black box (2026-11-25, Figma 03 18:3679, 11 137:598)
| What | Figma | Build |
|---|---|---|
| Box | 1.5 px black, 6 px corners | Same |
| Handles | 7 x 7, black fill and line, 2 px corners, on all four corners | Same; all four resize |
| Path line | about 2 px, no start or end dots | 2.1 px, no dots. `docs/figma/build-canvas-1440x1024.png` |

Not matched (not asked for): Figma 03 shows the selected path's line in a darker purple with a soft glow.

## 2026-11-25 Several paths at once (R16, not in Figma)
| Part | James's words | Build |
|---|---|---|
| Selection rectangle | thin black outline, light grey fill | 1 px #000000, fill rgba(168,162,158,0.18), square corners |
| Group box | one black box round them all, same square handles | same `.dm-box` and 7 x 7 handles, never turned |
| Group card | "3 paths selected" and a "Delete" button | Path panel title style; full-width 44 px button in the Figma danger colours #FCA5A5 / #7F1D1D, 12 px corners |

## 2026-11-25 Top bar and Export popover (Figma 287:4718, 287:6527)
| Part | Figma | Build |
|---|---|---|
| Bar | 248 x 58, padding 10/8, gaps 16, line 1 x 24 white 15% | Same (shown at the 0.9 UI scale). `docs/figma/build-export-popover.png` |
| Popover | 300 wide, 8 px under the bar, centre x 720 = bar = scene | Same, centred on the bar and the scene |
| Rows, title, button | Bold 16 title; All semibold 14; scenes medium 14; gaps 12; tick 18 x 18 #6B3FD8 | Same; tick is the exported Figma SVG |
| Unticked box | not drawn | 18 x 18 empty box, 1.5 px #A8A29E, 5 px corners |
| Button off | not drawn | the Export button at 45% |
| Row click area | 18 px rows, 12 px apart | whole row, 30 px high (6 px each side). Below the 44 px rule, to keep Figma's spacing: James to decide |
| Undo/Redo greyed out | not drawn | icon at 35% (as before) |
Not checked: the 1430 x 757 size (the browser window was 1280 x 657).
- 2026-11-25 (James): the Export popover's 30 px rows are kept. The rule is now: clickable rows and buttons at least 24 x 24 px (WCAG 2.2 AA), 44 px for main buttons.

## 2026-11-25 Add tiles (Figma 262:3972)
| Part | Figma | Build |
|---|---|---|
| Add tiles | 66 x 66, dashed #A8A29E, 8 px corners, 6 px gaps | Same, now clickable |
| Hover / pressed | not drawn | white at 8% / 14% over the tray |
| Full path (12) | not drawn | add tiles at 45%, tooltip "A path holds up to 12 objects" |
| Light object on the white tile | not drawn | thin #A8A29E outline (new white text would be invisible) |
- 2026-11-25: the "light object on the white tile" outline is removed; new text is #17121F, so it shows on the tile and the scene.

## 2026-11-25 Object box (task 7; Figma 03)
| Part | Figma | Build |
|---|---|---|
| Object box | Figma 03 selection look | same `.dm-box` and 7 x 7 handles, turned with the object. `docs/figma/build-object-box.png` |
| Selected tile | not drawn | 2 px #6366F1 ring |
| Replace click area | 16 px button | 24 px (was 44), so the rest of the tile selects |

## 2026-11-25 Image card (Figma 272:2511, 269:2547)
| Part | Figma | Build |
|---|---|---|
| Back button | #1C1917, 12 px corners, 10/12 padding, chevron 16, Semi Bold 14 | Same, plus the panel shadow so it reads as a button. `docs/figma/build-image-card.png` |
| Title | "Image", Extra Bold 18/28 | the object's name (R14.4), same type |
| Drawer, card, Replace, switch row, Remove | sizes and colours as in the frame | Same |
| Switch off | not drawn in this frame | the existing 39 x 24 off switch next to the 40 x 24 on switch |
| Hovers | not drawn | Replace: undo hover/pressed colours; Remove and back: brightness or #3C3835 |
| Tile select vs replace | replace button in the tile's middle | the replace button keeps its 24 px area; the rest of the tile selects |

## 2026-11-25 Shape card, Text card, Font menu (Figma 272:2512, 272:2513, 258:5828)
| Part | Figma | Build |
|---|---|---|
| Title | "Shape" / "Text" | the object's name (R14.4) |
| Shapes, swatches, words, Font + size + B, menu rows | sizes and colours as in the frames | Same. `docs/figma/build-text-card-font-menu.png` |
| B off | not drawn | the B button at 40% for one-weight fonts |
| Custom colour | rainbow swatch | shown, not clickable until task 10b |
| Font menu search focus | not drawn | 2 px white ring (focus rule) |
| Font menu height | about 530 | at most 420, scrolls |
- The "Selected tile" ring listed for task 7 is removed in task 9: the card replaces the tiles when an object is selected.

## 2026-11-25 Colour picker (Figma 256:5707, 256:5780)
| Part | Figma | Build |
|---|---|---|
| Box | #1C1917, 1 px #36312C, 12 px corners, padding 12, gap 12, drop shadow | Same. `docs/figma/build-colour-picker.png` |
| Square, hue bar | exported pictures, 224 x 150 and 224 x 12 | drawn with CSS gradients (they change with the hue, so a fixed picture cannot be used); same sizes |
| Knobs | white ring circles | 16 px, 3 px white ring, the colour inside |
| Hex row, Recent | 36 px preview and field; 24 px chips, 6 apart | Same; "Recent" hides while empty |
| Place | left of the card | 8 px left of the card, top 30 px above the swatch row |
- 2026-11-25 (James): picture tiles no longer show the Figma "Hover on added objects" overlay (193:18316). The tile is one select button; "Replace Image" in the Image card replaces the picture. This replaces the task 8 "Tile select vs replace" row.

## 2026-11-26 Scene card (Figma 01, 36:1576)
| Part | Figma | Build |
|---|---|---|
| Card | 320, #1C1917, 20 px corners, padding 12, gap 8 | Same |
| Width, Height | 116 x 40, #404040, 10 px corners, Semi Bold 14 | Same, typeable |
| px | 40 x 40 white, 1 px #D6D3D1 | Same; a label, not a button (only px exists) |
| Swatches | 7 solid incl. Custom colour, 7 gradients | Same; ring on the one in use |
Not checked side by side at 1440: the browser window was 1280 wide. `docs/figma/build-scene-card.png`.

## 2026-11-26 Start screen (Figma 00, 78:598) at 1440 x 1024
| Part | Figma | Build |
|---|---|---|
| Logo, banner, title, formats, webs, sky, graveyard | as in the frame | Same. `docs/figma/build-start-screen-1440x1024.png` |
| Template cards | still pictures with faded copies along the path | the real template drawn live where it comes to rest; hover plays it (R1.2). No faded copies |
| Custom size | not drawn | two fields on the band, after the format choice |
| Hover on a format | not drawn | white at 8% |
Not checked at 1430 x 757.

## 2026-11-26 New scene window (Figma 05, 90:1120)
| Part | Figma | Build |
|---|---|---|
| Window, header, formats, Custom size, grid, detail panel, name, buttons | as in the frame | Same. `docs/figma/build-new-scene.png` |
| Close x | the icon is dark on the dark window (nearly invisible) | same Figma icon, shown white (CSS invert) |
| Thumbnails | still pictures, cropped | the real template, fitted (small templates look smaller) |
| Behind the window | the editor blurred and dimmed | black at 35% and a 6 px blur |
| Scene tabs | not drawn | a dark pill row above the wooden bar; current scene #6B3FD8 (flagged to James) |

## 2026-11-26 Export window (Figma 09, 09b, 09c)
| Part | Figma | Build |
|---|---|---|
| Settings window | 520 wide, sizes and colours as in 89:2443 | Same. `docs/figma/build-export-settings.png` |
| Rendering | cauldron, status, bar, line, Cancel export | Same; the bubbles rise (Figma note "loop the bubbles upward") |
| Done | tick, "Your MP4 is ready", Export again, Download MP4 | Same. `docs/figma/build-export-done.png` |
| Several scenes | not drawn | title "Export 2 scenes", size "Each scene at its own size", "2 files, one per scene" |
| Fonts that fell back, MP4 missing | not drawn | a dark note box (#292524) under the settings |

## 2026-11-26 Task 17 check at 1430 x 757
- The editor (Wide sample) and a reopened Reel project fit with every panel 10 px from the edge: `docs/figma/build-editor-1430x757.png`, `docs/figma/build-reel-reopened-1430x757.png`.
- Not taken at this size: the start screen (it needs an empty browser storage), the New scene window and the Export window.

## 2026-11-26 Visual check vs Figma at 1440 x 1024 and 1430 x 757
The harness (`/visual-check.html?w=1440&h=1024`, and `w=1430&h=757`) gives true windows of both sizes; every screenshot below is 1440 x 1024 or 1430 x 757 pixels. All sizes in the build are Figma's times the UI scale 0.9 (listed above under "UI scale 0.9").

| Screen | Result | Screenshots |
|---|---|---|
| Start screen (00, 78:598) | Fix 1: the right web is now mirrored like Figma 102:698. At 1430 x 757 the graveyard covered the card names; the page keeps the graveyard's room under the cards, so a short window scrolls | `check-start-1440x1024-before.png`, `check-start-1430x757-before.png`, `check-start-1430x757-after-scrolled.png` |
| New scene window (05, 90:1120) | Fix 2: opens with Product reveal chosen, as in the frame. Fits at both sizes | `check-newscene-1440x1024.png`, `check-newscene-1430x757.png` |
| Export settings (09, 89:2443) | Matches: 468 x 456 on screen (520 x 511 x 0.9), same labels, segments, field, hint and buttons. No change | `check-export-settings-1440x1024.png`, `check-export-settings-1430x757.png` |
| Export rendering (09b, 89:3962) | Matches: 468 x 420 (520 x 468 x 0.9), cauldron, status, bar, line, Cancel export. No change | `check-export-rendering-1440x1024.png`, `check-export-rendering-1430x757.png` |
| Export done (09c, 89:5450) | Matches: 468 x 258 (520 x 286 x 0.9), tick, "Your MP4 is ready", Export again, Download MP4. No change | `check-export-done-1440x1024.png`, `check-export-done-1430x757.png` |

Intentional difference, Export window: the build centres the window in the window height in every state, so it moves when its height changes. Figma places the frames by hand a little above centre (09 top 197, 09b top 241.5 in a 1024 frame), with no shared rule. At 1430 x 757 the tallest state (settings) has 150 px above and below.

Sample text differs from Figma only because the sample scene is Wide 16:9 (1920 x 1080, "about 9 MB", 227 frames); Figma shows a Reel.

How the Export check was driven: a mouse click on "Export MP4" did not start the export in the agent's browser, three times, while a click on the GIF toggle worked. The cause was not found (the tool reports click points about 80 px left of the button's centre, which suggests it mis-measures the 0.9-scaled window). Shift+Tab from the window's first button to "Export MP4" and Enter started it each time. The demo-story test clicks the same button and passes; a click with a real mouse is on James's list below.

## Things I couldn't check (for James to test by hand)
- Click "Export MP4" with the mouse at 1440 x 1024 and check the export starts (see above).
- Press "Download MP4" on a finished export and open the file (the agent may not write outside the project folder, where downloads go).
- Firefox: GIF export end to end, and the note "MP4 needs Chrome, Edge or Safari".
- Safari: MP4 export end to end (WebCodecs H.264), and Download.
- A fresh-copy install: clone into a new folder, `npm ci`, `npm run dev`, `npm run build`, open the built site.
- Autosave in a private window or with a full disk (IndexedDB may refuse; the app should keep working).
- Reduced motion turned on in macOS settings (decorations hold still, the user's own preview still plays).
- Google Fonts with no internet: the Font menu and an export that falls back to Inter and says so.

## 2026-11-26 Start screen v8 and New scene window (Figma 310:598, 312:5483, 312:5904, 90:1120)
Checked side by side with the Figma frames at 1440 x 1024 and 1430 x 757 (harness `/visual-check.html`; dev links `?start=1&saved=1&format=post`).

| Part | Figma | Build |
|---|---|---|
| Logo | 307:24158, 171 x 50.3 at y 44 | Same file exported as SVG, words as outlines |
| Banner | 1360 x 186, 32 px corners, size cards 212 x 59, dashed Custom | Same |
| Webs | 307:24190, the net clipped into the banner corner | Same export; the right one mirrored |
| Continue row | 468 wide card at y 358 | Same; hidden with nothing saved |
| Template tiles | 188 squares, mockups per size | Same sizes, colours and icons |
| New scene tiles | 136, 4 per row, chosen edge #6B6BF5 | Same (the 188 tile drawn at 136) |
| New scene size line | "Best for YouTube and websites · 1920 × 1080" | Same; changes with the size |

Screenshots: `docs/figma/check-v8-start-{reel,post,wide}-1440x1024.png`, `check-v8-start-reel-1430x757.png` and `-scrolled.png`, `check-v8-start-post-1430x757-scrolled.png`, `check-v8-newscene-1440x1024.png`, `check-v8-newscene-1430x757-viewport.png` (the browser tool only kept the visible part of the page for this one; the whole window fits in the 757 high window).

Intentional differences:
- Title: Figma's heading frame sits 40 px right of centre (x 449.5 in the 1360 banner, centred would be 409.5); the build centres it over the centred size cards. Ask James if the offset is wanted.
- Tile pictures: Figma shows the Reel art cut to fill the Post and Wide screens. The build draws the real template at the picked size (each template is laid out for every size), so the tile shows what opens. In Post and Wide the price tag and the phone look smaller than in Figma.
- Figma shows the ghost trail in the tiles; the build draws one still frame (where the motion comes to rest) and plays on hover.
- "Use template" also shows on Blank canvas on hover (Figma only draws the hover on Product reveal).
- The Continue card's name is the name of the scene on the canvas; projects have no name.
- Custom picked: not in Figma; a white card with width and height fields in place of "+ Custom size".

## 2026-11-26 Logo in the editor (Figma 314:5615, hover 314:7530)
| Part | Figma | Build |
|---|---|---|
| Tab | #565252, 240 wide, corners 20 and 18, 50 high logo row | Same |
| Logo | ghost 41 x 34 and "DrawMotion" Raleway Bold 15, 4 apart, 20 from the left | Same, one SVG exported from 315:25427 with the words as outlines |
| Dark panel | #1C1917, corners 20 and 16, under the row | Same, unchanged inside |
| Tooltip | "Back to start screen", black at 90%, Medium 12, x 217 | Same (195 on screen at the 0.9 UI scale) |
Screenshots: `docs/figma/check-editor-logo-hover-1440x1024.png`, `check-editor-logo-zoom.png`, `check-editor-logo-1430x757.png` (the dev sample: there the logo is a plain picture, because the sample never saves).

Intentional differences:
- The wordmark is a picture of Raleway, not live text, so the app loads no font for it (the design rules say Inter only for UI text).
- The click area is 44 px high (the 34 px logo plus room above and below).

## 2026-11-26 Shooting stars on the start screen
Three stars fly at once on their own loops. Three screenshots of the start screen caught no star in flight (a flight lasts 0.8 s; the same happened with the editor's star), so this is checked by the tests only.

## Things I couldn't check (added 2026-11-26)
- Watch the start screen for half a minute: a few shooting stars at a time, behind the banner, none with reduced motion on.
- In the editor, press the logo straight after a change, then Continue: the change is there.

## 2026-11-26 Banner size cards, solid (Figma 310:598 updated)

Cards not picked and "+ Custom size" are solid #7549EB and sit above the webs; the picked card is white. Checked at 1440 x 1024: `docs/figma/check-v8-banner-solid-1440x1024.png`. Hover (not in Figma): the card brightens a little.

## 2026-11-26 Custom size window (Figma 321:6020), dim (321:6262), "‹ Path n" hover
| Part | Figma | Build |
|---|---|---|
| Window | 440 wide, #26221F, 20 px corners, padding 24, 20 apart, shadow 0 20 48 black at 50% | Same |
| Boxes | #2E2A25, 1 px white at 50%; the one being typed in 2 px #8B6CF0; value Semi Bold 16, "px" Medium 14 #A8A29E | Same |
| Ratio button | 40 x 44 at the end of the row, a 🔗 character | Same place; the character shown grey (it is an emoji, so the browser draws it in colour unless greyed) |
| Preview | #2E2A25, 14 px corners, shape #6B3FD8 at 18% with 1.5 px #9B7BFF | Same, redrawn as you type |
| Help line and preview label | drawn but hidden in the frame | Shown, as James asked |
| Buttons | Cancel white at 10%, "Use this size" #6B3FD8 | Same; "Use this size" at 40% when the sizes are not valid |
| Dim | black at 70% | Same for Custom size, New scene and Export; the old 6 px blur is gone |
Screenshots: `docs/figma/check-custom-size-window-1440x1024.png` (before the dim change, with the old blur) and `docs/figma/check-custom-size-dim70-1440x1024.png` (with the 70% dim; matches 321:6020).

Intentional differences:
- James's note says the ratio button sits between Width and Height; Figma 321:6280 puts it after Height. The build follows Figma. Ask James.
- The ratio button's icon is the 🔗 character, as in Figma (a text layer, so it could not be exported as an icon).
- "‹ Path n" hover is #2A2622 (James), not #3C3835.

## Things I couldn't check (added 2026-11-26, later)
- The "‹ Path n" hover in the browser (the agent's browser cannot hold a hover on it reliably).

## 2026-11-26 Lines on top and one window style
- Path lines are 2 px and sit above every object; the pause marker shows over the star and the word SALE in the sample (`docs/figma/check-lines-on-top.png`).
- Every window sits on black at 70% with a 6 px blur and has the New scene window's shadow (`docs/figma/check-dim-blur-custom-size.png`).
Intentional differences: Figma 321:6262 has no blur and 321:6263 has a stronger shadow (0 20 48 black at 50%); James asked for the blur and one shared shadow.

## 2026-11-26 Scenes side by side (Figma 324:6125) and the time readout (317:9603)
| Part | Figma | Build |
|---|---|---|
| Row | scenes left to right, tops lined up, 40 px apart at that zoom | Same (200 scene pixels apart) |
| Names | film icon 14, Semi Bold 12 white (active), Medium 12 #A8A29E (others), 6 apart | Same |
| Active outline | 2 px #8B6CF0, 4 px outside, 6 px corners | 1 px (James), 4 px outside, 6 px corners |
| Readout | dot 6 px #8B6CF0, "00:03" Semi Bold 13 white, "/" white at 40%, "00:08" white at 60%, 5 apart, right edge on the scene's | Same, tabular numbers |
| Scene tabs | none | removed |
Screenshots: `docs/figma/check-scenes-side-by-side.png`, `check-scenes-switched.png` (after a click on the second scene; nothing moved), `check-time-readout.png` (the sample, playing: "● 00:08 / 00:08").

Intentional differences: the outline is 1 px (James), not Figma's 2 px. The other scenes show a still picture without lines.

## Things I couldn't check (added 2026-11-26, night)
- Rename a scene by double-clicking its name in the browser (tested in jsdom only).
- Many scenes (5 or more): Fit makes them small; pan along the row.

## 2026-11-27 Start screen never scrolls (Figma 310:598 at 1440 x 831, graveyard 333:6305)
| Window | Gaps | Tiles | Result |
|---|---|---|---|
| 1440 x 831 | Figma | 188 | Same as Figma |
| 1430 x 757 | 65% | 188 | All fits |
| 1280 x 720 | 48% | 176 | All fits |
Screenshots: `docs/figma/check-start-noscroll-1440x831.png`, `-1430x757.png`, `-1280x720.png` (with the Continue row). In each, the template names end above the ground strip and clear of the edge groups, and nothing is cut off.
Intentional difference: at 1280 wide the template row is drawn at 94% so it stays clear of the right edge group.

## 2026-11-27 Intro guide (Figma 338:7960, slide 1 over the start screen 338:7594)
| Check | Result |
|---|---|
| Slide 1 at 1440 x 831 over the start screen | Same as Figma 338:7594 (`docs/figma/check-intro-guide-1440x831.png`) |
| Slides 2-5 | Pictures are the Figma illustrations exported as SVG; text, dots and buttons as in 338:7960 |
| Focus on opening | No ring until Tab (the window takes focus) |
Not yet settled: the ghost outline colour on slide 1 waits for James; it is kept as exported from the frame.

## 2026-11-27 Intro guide, final design (Figma 338:7960; slide 1 is now 344:7737)
| Slide | Change | Result at 1440 x 831 |
|---|---|---|
| 1 | White rays over the lavender glow, ghost outline #0B113C | Same as Figma (`docs/figma/check-intro-guide-1440x831.png`, replaced) |
| 4 | Feel chips as one centred row (x 88 to 432 in 520) | Same as Figma |
| 5 | Two white 50% cards behind the MP4 card, tilted -14.4° and 14° | Same as Figma |
The outline colour question for slide 1 is settled (#0B113C). Found in the check: after a mouse click on Next, pressing → showed Chrome's focus ring on the button; fixed so the ring only follows Tab.

## 2026-11-27 Editor step tour (Figma 337:6407, 337:8385, 337:10343, 337:12321, 337:14299)
| Step | Target | Bubble, pointer, ghost | Result |
|---|---|---|---|
| 1 | Draw a path | right of it, pointer left, ghost mirrored | Same as Figma (`docs/figma/check-tour-step1-1440x1024.png`, `-1430x757.png`) |
| 2 | Image tile | left of it, pointer right | Same (`check-tour-step2-1440x1024.png`) |
| 3 | Glide (first feel) | left, pointer right | Same (`check-tour-step3-1440x1024.png`) |
| 4 | Add a pause | left, pointer right | Same (`check-tour-step4-1440x1024.png`) |
| 5 | Export | under it, centred, pointer up, ghost mirrored | Same (`check-tour-step5-1440x1024.png`) |
Found in the check: Figma gives a mirrored layer's x at its right edge, so the first build put the ghost on steps 1 and 5 65 px too far right; fixed (left = x - 65.36).
Intentional differences: Skip has 4 px above and below (text only in Figma) so its click area is 24 px high. Step 3 rings the first feel (Glide) as the frame does, not the whole feel row. The tour is drawn at the UI scale (0.9) like the rest of the chrome.

## 2026-11-27 Ghost tooltips (Figma 338:8100)
| Tooltip | Result |
|---|---|
| Undo ⌘Z (hover, 1440 x 1024) | Same as Figma 338:8134 (`docs/figma/check-ghost-tooltip-undo.png`) |
| Back to start screen, Redo, preset tiles | Same component, same look |
Intentional difference: the top bar and preset tooltips sit 12 px under their control (was 8) so the ghost's head, 10 px above the tooltip, clears the control.

## 2026-11-27 Thinner selection box (James; replaces the Figma 03 1.5 px line and 7 x 7 handles)
| Part | Before | Now |
|---|---|---|
| Line | 1.5 px black, 8 px outside | 1 px black, on the bounds |
| Handles | 7 x 7, black line | 3 x 3, black, no line |
| Resize area | 8 px round the old corner | 8 px round the new corner |
| Grab, stretch, rotate areas | round the 8 px box | the same areas, unchanged |
Screenshot: `docs/figma/check-selection-box-thin.png`. Intentional difference from Figma 03: these sizes come from James, not the frame. Exports never draw the box (it is the editing overlay only).

## 2026-11-27 Intro guide animations (checked in the browser at 1440 x 831)
| Slide | Seen moving |
|---|---|
| 1 | Ghost floats, rays turn, glow pulses; still frame = Figma |
| 2 | Picked look on Post, lifted |
| 3 | Line half drawn; later the dot at the line's end |
| 4 | Dot resting at the marker; one chip picked at a time |
| 5 | Back cards fanned out |
Intentional differences: slide 4's moving dot is not in the Figma frame (the animation needs it; hidden when still). Slide 5's back-card icons are hidden while the cards move.
Found in the check: the chips all changed together, because the `animation` shorthand outranked the per-chip delay. Fixed with a more specific delay rule.

## 2026-11-27 Export popover rows
Intentional difference from Figma 287:6534: rows show the scene's own name ("Intro", "James"), not "Scene 1 · Intro" (James). Only the scene being edited is ticked when it opens.

## 2026-11-27 Selection box handles 6 x 6
Handles are now 6 x 6 black squares (James; were 3 x 3 in the row above). Everything else in "Thinner selection box" stays.

## 2026-11-27 Dashed path lines
Screenshot `docs/figma/check-dashed-path-lines.png` (1440 x 1024): 1.5 px dashed indigo lines over the objects, solid pause marker, no dots or arrows. James's call, not from a Figma frame. Where a line crosses an object of the same indigo, it cannot be seen there (same colour).

## 2026-11-27 Selection box on dark scenes
White line and handles on dark backgrounds, black on light ones (James; not a Figma frame). Covered by tests in `SelectionInk.test.tsx`. Things I couldn't check: no side-by-side screenshot on a dark scene yet; the sample project has no dark scene.

## 2026-11-27 Path line on purple scenes
White dashed line when the background is close to the line's purple (James; not a Figma frame). Covered by tests. Things I couldn't check: no screenshot on a purple scene yet (the sample has none).

## 2026-11-27 Path line layering
Screenshot `docs/figma/check-line-layering.png` (1440 x 1024): the selected path's dashed line runs over the star and "SALE"; another path's line runs under the orange square. Pause marker on top. James's call, not a Figma frame.

## 2026-11-27 Lighter windows over the dim
| Window | Screenshot | Result |
|---|---|---|
| Custom size | `docs/figma/check-window-custom-size.png` | lighter surface, boxes and preview stand out, border shows |
| Intro guide | `docs/figma/check-window-intro-guide.png` | same |
| New scene | `docs/figma/check-window-new-scene.png` | side panel one step lighter |
| Export | `docs/figma/check-window-export.png` | Size field lighter |
Intentional difference from Figma (windows #1C1917): James's call, 27 Nov.

## 2026-11-27 Custom size preview caption removed
Intentional difference from Figma 321:6020: no "1200 × 800 · 3:2" caption under the preview (James). Screenshot `docs/figma/check-window-custom-size-nocaption.png`.

## 2026-11-27 Custom size: no rule line, sizes snap
Screenshot `docs/figma/check-window-custom-size-snap.png`: no line under the boxes; a typed 80050 became 3840 on leaving the box, and the preview turned tall. Intentional difference from Figma 321:6020 (James).

## 2026-11-27 Cauldron glow breathes
During a real MP4 export at 1440 x 1024: `docs/figma/check-cauldron-glow-strong.png` (frame 48, wider, brighter glow) and `docs/figma/check-cauldron-glow-soft.png` (frame 144, softer). James's call, not a Figma frame.

## 2026-11-27 Step tour on a blank canvas; preset tiles without tooltips
`docs/figma/check-tour-blank-step2.png`: on a blank canvas, Next on step 1 added the starter Arc (selected, Undo on) and step 2 points at Image; steps 3 and 4 followed, and `check-tour-blank-step5.png` shows step 5 at Export. `check-preset-no-tooltip.png`: hovering Arc shows no tooltip. Intentional difference from Figma 338:8100 for the preset tiles (James).

## 2026-11-27 Tour clean-up; cauldron box
`docs/figma/check-tour-skip-blank.png`: blank canvas, Next (starter Arc), Skip: a blank white scene, "No paths yet", Undo greyed out. `check-cauldron-box.png`: the cauldron box during an export is #36312F, one step lighter than the window.

## 2026-11-27 Export done window v3 (Figma 363:9392)
Real MP4 of the sample (16:9) in the browser: `docs/figma/check-export-done-v3-wide.png`. Video plays on a loop with pause, progress and "0:07 / 0:07"; spec sheet File, Size, Length, Frame rate, File size from the file; Ready for YouTube, Websites; Download; x. Same values as Figma (padding 20 24 20 20, gap 28, sheet #36312F 12 px, Download #6B3FD8 12 px, x 28 square 8 px).
Intentional differences: a wide video gets a 336 wide box and sits in the middle of the details (Figma shows only 9:16). The play icon is not in Figma (only pause is): it is the pause button's circle with the triangle from Figma's preview play button. Things I couldn't check: a 9:16 export in the browser (the sample is 16:9); the tests cover the 9:16 tags.

## 2026-11-27 Export done v3, redrawn (Figma 363:9392)
Real 9:16 MP4 (Product reveal) in the browser: `docs/figma/check-export-done-v3-reel.png`. Full-height dark panel on the left, the video 252 x 448 with 20 px round it, the details centred with Download 40 below the tags, x top right; window corners 32 as in Figma. Tags Reels, TikTok, WhatsApp Status. Intentional difference: the x sits 20 px from the edges (James's note; Figma has 19 and 15).

## 2026-11-27 Spec 5 "Describe it" (Figma 360:7525 idle, 362:7552 typed, 362:7971 setting up)
Browser window 1280 x 657 (the gaps shrink, as the layout rules say), compared with Figma at 1440 x 831: `docs/figma/check-describe-idle.png`, `check-describe-typed.png`, `check-describe-setting-up.png` (lavender edge, "Reel 9:16" and "Arc path" done, Stop, status line, templates at 35%), `check-describe-opened.png` (the editor with Price-tag drop, an Arc path, Bounce and "20% off"). Prompt box, chips, send, "Try:" chips, ghost and Continue pill match Figma's sizes and colours.
Intentional differences:
- The ghost has no outline: that Figma layer (360:7888) would not export.
- The size menu is not in Figma (a small white list in the chips' look).
- "Reading your words…" shows while the answer is on its way (Figma has only the recipe's steps).
- The send and stop buttons are 40 px as drawn, under the 44 px for main buttons; they sit inside the box. The Continue button is 32 px high as drawn.
- The Continue pill's heading row is 47 high (the pill's height) instead of 20, with the gaps moved so 1440 x 831 is unchanged; a short window then never pushes the pill onto the banner.
- Not checked at 1440 x 1024 or 1430 x 757: the browser window here is 1280 x 657. The layout tests cover those sizes.

## 2026-11-28 Privacy line under the prompt box (James; not in Figma)
"What you type is sent to Google's Gemini AI to set up your post. Your photo stays on your device." One line, Inter 11/14, white at 60%, centred, 174 px under the top of the box (band y 260 to 274, inside the 276 px banner), under the "Try:" row and the status line. Intentional difference from Figma 360:7525 (James's request). Things I couldn't check: a screenshot, because the browser tool's screenshots failed this session; tests cover the text, that it stays while setting up, and its font.

## 2026-11-29 Job A: every Apple-look screen against Figma (page 391:9344)
Measured with `public/measure.html` (getComputedStyle written into the page title). Tables per screen in
`docs/design/figma-match/`. Screens: 01 matches, 01b matches (1 px), 02 / 02b match, 03 matches, 04 matches, 05 matches
(Skip padding), 08 matches (two open items below), 10 matches, 11 matches (pointer), 12 matches, 13 matches by CSS.
Differences left, each on purpose or waiting:
- 01: the Continue pill is 0.9 px narrower (Chrome draws "Mary's sneaker reel" a little narrower).
- 01b: the size menu is 164.5 high, Figma 166 (the line block is 8.5, Figma 9.5).
- 03: no status line under the box (Figma has a "Status" text layer); James removed "Setting up your post…" as filler, and the status chip says the same, read out as role=status.
- 05: Skip has 19.3 px each side (Figma 16): the pill recipe James set on 28 Nov for window buttons. Next matches.
- 08: the top bar sits 10 px from the top (Figma "Top bar (new)" 15): the edge rule (every bar 10 px from the window edge, 23 Nov). Asked in QUESTIONS.md.
- 08: "Edit with AI" (162 x 42) is not in the top bar yet: it belongs to Job B part 2; a button that does nothing would mislead.
- 08: "More options" has one line; Figma still shows "Spacing, smoothness, direction, loop" (James removed it as filler).
- 08: the panels and the top bar have no drop shadow: Figma's Apple-look frames have none (the 25 Nov design.md says "soft panel shadow"). Asked in QUESTIONS.md.
- 08: Figma's Paths header has no + button; none was added (an older note planned one).
- 11: the tour pointer is 13 px lower than in Figma.
- 13: not checked live tonight (needs a real export in the agent's browser); the CSS is checked by the ExportWindow tests.
- AI effects: all three checked live, see `docs/design/figma-match/ai-effects.md`.
- Windows on 1430 x 757: not checked by eye; the layout tests cover that size.

## Job B (29 Nov): stage 06/07 and Edit with AI 08
- Built from Figma values read with get_design_context (scrim, result 394 x 700 r28, rail 52 wide with 52 x 89 tiles, pill 250 x 46, prompt bar 720 x 120, Edit with AI 162 x 42). Sizes are covered by `ResultStage.test.tsx` and `EditWithAI.test.tsx`.
- Not checked by eye tonight: the stage open, making and arriving screenshots at 1440 x 1024, and 1430 x 757.
- Not checked: the live vertical wave reveal (needs WebGL2 in a real browser; tests cover the instant swap).
- Not checked: live Gemini results; the 8 contact sheets in `docs/design/ai-results/` are from the stand-in designer.
- The 08 note above ("Edit with AI is not in the top bar yet") is now out of date: the button is built.
- 08: Figma draws no hover for "Edit with AI"; it uses the editor's hover grey #3C3835 (Figma 271:2681).

## Job B Figma match (29 Nov): 06, 07 and Edit with AI (tables in `docs/design/figma-match/06-07-result-stage.md`)
- All parts measured with getComputedStyle at 1440 x 1024 and 1430 x 757; every mismatch fixed (blur values, rail rings, pill place, Stop colour, player controls, photo chip height, the actions' corner on a short window, the Edit with AI padding).
- 06 Send: Figma draws it ready (#6B3FD8) next to the grey example words; ours stays faded until you type, like the start screen (an example is not sent by itself; Tab takes it).
- 06 heading: Figma's Heading frame is empty, so the words are for screen readers only.
- 06 chips: the photo chip's x leaves the photo out of the next version; the size chip's menu has no "Custom size…" on the stage (the next version takes one of the three formats).
- Not checked by eye: side-by-side screenshots of 06 and 07 and the wave frames. The agent's browser gave stale or timed-out screenshots for the stage; the numbers above come from the page itself. Needs a look in a real browser.
- The stage wave took 6.3 s from showing to clearing in the agent's (background) tab; not timed in a front tab.

## 29 Nov: manual controls fixes
- Swatches keep the 1px white 12% ring from the spec and gain a second 1px white 12% ring outside it, so a dark colour shows on the #1C1917 panel. This is an addition to the spec. [check against Figma]
- Not checked by eye in the browser: the picker without the stray box (the test checks that no shadow element is made).
