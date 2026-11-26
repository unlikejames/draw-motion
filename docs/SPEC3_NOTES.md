# Notes for Spec 3 (drawing tools)

Things Spec 2 prepared or promised, so Spec 3 does not forget them.

- **Drawing fade.** While a Freehand or Pen path is being drawn, set the render option `focusPathId` to the path being drawn (`paintPreview` passes it to `renderScene`). All other path lines and pause markers are drawn at 20% opacity and the new line at 100%. Clear it (set to undefined) when the drawing is finished or cancelled. No button. Objects are never faded. Built and tested in Spec 2 task 21; not wired to any tool yet.
- **A new path is selected the moment it is finished** (store action `addFinishedPath`, already in Spec 2 and tested). Call it from Freehand release, Pen close, Enter or Done, and shape placement.
- **Hidden layers stay out of the export.** The export must draw `withoutHidden(scene, hiddenPathIds)` (in `src/render/scene.ts`) and size the video from that scene too, so a hidden layer that is the longest one does not stretch the video. The editor's hidden set lives in the editor store (`hiddenPathIds`).
- **Layer order.** The first path in `document.paths` is the top row of the Motion Stack and draws on top. New paths from the drawing tools should be added at the top (index 0) so the new path is on top, unless James decides otherwise.
- **Show line** (`Path.showLine`, absent = on) hides a path's line and pause markers on the canvas only. The export never draws lines.
- **Pause points** (changed 2026-11-25): hovering a marker shows an x badge at its top right; the x removes it (one undo step). Clicking a marker only selects it; the selected one is #1E1B4B with no ring (Figma 260:5790). The card has no x. The seconds are typeable, 0-600 with decimals. The "Pause point" sub-tool adds them (an indigo marker, no text on the canvas).
- **Image card, Scene card, Add Image and Add Shape tiles** are not built (shown disabled). Face Direction lives in the Image card in Figma.
- **Pause icon on the round Play button** has no Figma picture. Ask James whether Figma should get one.
- **Zoom and pan** (task 20): the drawing tools must use `clientToScene` from `view.ts` for every pointer position, so drawing works at any zoom.

## What Spec 3 left for later (2026-11-24)
- **The Pause point card on a path with no objects** shows "0 sec" with no rows: a new drawn path has no objects yet, so there is no object to set a hold for. It works once objects can be added (Spec 4).
- **Pen icon files** and the old `night-sky.svg`: deleted 2026-11-24 with James's approval. `scripts/split-night-sky.mjs` now takes a fresh Figma export of 200:624 as its argument.
- **No editable points** (James, 2026-11-25): selecting a path shows only its box (move, resize, rotate). Add point, Remove point, point and handle drags, Alt-click and the Delete key for points are gone; the sub-tool bar shows only Pause point. Screen 07 is parked. The point maths in `anchorEdits.ts` (except `withCurve`) is now used only by its tests.

## Spec 4 list
- **Scene card** (Figma 01, right panel when nothing is selected): Width, Height, a px button and Color swatches. Today the right panel shows "Pick a path to change how it moves." instead.
- **Text objects** and **Direction** (forward or backward): planned, James designs them in Figma first. Trail is dropped.
- **Scenes work like slides** (James, 2026-11-24):
  - Only one scene is ever shown on the canvas. Several scenes never sit side by side.
  - A project can have more than one scene. "Create new scene" opens the New scene window (Figma screen 05); "Create scene" makes it and switches the canvas to it.
  - The Scene picker in the top bar ("Scene 1" with the arrow) lists the scenes and switches between them.
  - Export exports the scene currently on the canvas.

## What is left after Spec 4 (2026-11-26)

Built: every Spec 4 task 1-16 (with 4b-4p, 9b, 10b). Task 17 is done except the item below that waits for James.

Waiting for James:
- **Unused files** (task 17, done 2026-11-26: deleted with James's approval): 12 asset files nothing imports: `src/templates/assets/logo-circle.svg`, `src/editor/assets/play-icon.svg`, `web-reel.svg`, `wood-1.png`, `wood-2.png`, `spider-web-small.svg`, and in `src/editor/assets/figma/`: `slider-knob.svg`, `pause-thumb-shoe.svg`, `pause-thumb-star.svg`, `obj-bat.svg`, `obj-sneaker.svg`, `obj-pumpkin.svg`. Not deleted.
- **Back to the start screen** (R11.4): no Figma frame places the Draw Motion logo in the editor, so there is no way back to the start screen yet.
  - Settled 2026-11-26 (James, Figma 314:5615 and hover 314:7530): the logo sits in a grey tab on top of the left panel and goes straight back to the start screen (no question; the work is saved first, and "Pick up where you left off" brings it back). Built.
- **Scene tabs** (decided 2026-11-26): James keeps the dark tabs above the wooden bar as they are.
- **Several scenes in one export**: one file per scene now; a joined video was not asked for.

Not done (should have, product.md): convert to editable path, keyboard shortcuts list, delete/duplicate path buttons, a starter sample image beyond the templates.

Not checked: side-by-side at 1430 x 757 for every window (the editor and a reopened Reel scene were checked: `docs/figma/build-editor-1430x757.png`, `build-reel-reopened-1430x757.png`).
