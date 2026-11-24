# Tasks: Drawing tools (Spec 3)

Implements `requirements.md` and `design.md` in this folder. Tasks run in order. Each task ships with its own tests. Commits are named `Spec 3 Task N: ...`, on branch `spec3-drawing-tools`, one pull request at the end.

Marks: **[PBT]** = property-based tests (fast-check). `R3.4` = Requirement 3, criterion 4. **[UI]** = the task starts by reading its Figma nodes (`get_design_context`, `get_screenshot`), exports icons from Figma into `src/editor/assets/figma/`, and ends with the side-by-side screenshot check at 1440 x 1024 and about 1430 x 757; differences go in `docs/VISUAL_CHECK.md`.

After every task (steering `documentation.md`): run `npm run check`, tick the task here, update `docs/BUILD_LOG.md` and, when they apply, `docs/KIRO_USAGE.md`, `docs/DECISIONS.md`, `docs/CHALLENGES.md`, then commit locally.

Changed 2026-11-24 (James): no Pen tool, no Convert step, points are edited with Move on any selected path, the sub-tool bar shows whenever a path is selected. Old tasks 9 (Pen drawing) and 14 (Convert) are dropped; the rest are renumbered. The maths of tasks 1 to 5 stays.

## Phase 1: Geometry (pure, no React)
- [x] 1. Path source and curve basics. `Anchor`, `PathSource`, `Path.source?` in `src/engine/types.ts` (the engine ignores it). `src/editor/draw/bezier.ts`: `flatten`, `splitCubic`, `splitSegmentAt`, `nearestOnPolyline`, `nearestOnCurve`. **[PBT]** flatten starts and ends at the points, closed paths end at the start, every true-curve point within the flatness, no equal neighbours; split keeps the shape; nearest is never farther than a sampled point.
  - Covers: R10.2, R10.3.
- [x] 2. Freehand smoothing helpers. `smoothFreehand.ts`: `simplify`, `cutCorners`, `straightLine`, `lineLength`. **[PBT]** ends exact; dropped points within the tolerance; deterministic.
  - Covers: R2.5.
- [x] 3. Curve fitting. `fitCurve.ts` (Schneider, corner points at sharp turns) and `mergeSegments` (exact after a split). **[PBT]** every point within the tolerance; ends exact; never more points than given; split then merge gives the same handles.
  - Covers: R2.2, R2.7, R8.5.
- [x] 4. Point edits. `anchorEdits.ts`: `moveAnchor`, `moveHandle` (smooth keeps the pair in line; Alt breaks it), `setSmooth`, `addAnchorAt`, `addAnchorNear`, `removeAnchor` (minimum 2 open, 3 closed); `points` rewritten from the curve every time. **[PBT]** points always equal the flattened curve; add keeps the shape; add then remove gives the same path; smooth pairs stay in line; the input never changes.
  - Covers: R5.2-R5.5, R5.9, R8.4, R8.5.
- [x] 5. Whole-path move, resize and shapes. `transformPath.ts` and `shapes.ts`. **[PBT]** move and back, resize and back are the identity; pause fractions unchanged; every shape fits any scene; start points as R3.3.
  - Covers: R3.2, R3.3, R3.6, R6.2-R6.4.

## Phase 2: Store and plumbing
- [x] 6. New paths, hit-testing and the store. `newPath.ts` (`pathFromCurve`, `freehandToCurve` with the 1.5-screen-pixel fit and the Shift line, next free id, default motion and feel, no objects); `hitTest.ts` (handle, point, box corner, box inside, path line, top-most first, hidden paths skipped, radii in screen pixels); store: `draft`, `subTool`, `selectedPoint`, `toast` (one at a time), `addFinishedPath` (top of the stack, selected, tool Move, one undo step); `setTool` and `selectPath` clear sub-tool and point selection; undo and redo repair the point selection; drop `'pen'` from `ToolId` and `source.kind: 'freehand'` from the types. **[PBT]** a freehand line becomes a curve within the tolerance with exact ends and no more points than drawn; hit-testing finds a point at any zoom; any sequence of tool, draft, sub-tool and toast actions leaves the undo stacks unchanged; a finished path is selected in the same action (the test `tech.md` asks for).
  - Covers: R2.2, R2.3, R2.7, R4.1, R4.3, R9.2, R10.1, R10.3.
- [x] 7. Tools panel without Pen, toasts and keys. **[UI]** Read Figma 25:1186 and frames 01 to 03, 07, 11: remove Pen from `ToolsPanel` (and its icons and words), match the new spacing; `Toasts` (red "You can only draw inside a scene", hint with close x, auto-hide, one at a time, `role="status"`); no hint bar (James removed both hints of Figma 07 and 11 on 2026-11-24; `HintBar` was built, then dropped); `useKeyboard`: Escape, Delete, Backspace (no tool keys), ignored while typing. Tests: no Pen anywhere; toasts; no hint bar is shown; keys.
  - Covers: R1.2, R1.5, R5.6, R5.7, R8.6, R9.1, R9.4.

## Phase 3: On the canvas
- [x] 8. Freehand. `DrawLayer` with the pointer catcher, the Freehand state machine, the inside-scene rule, clamping, Shift line, first-use Shift hint with `localStorage`, minimum length, point cap, the draft drawn as a temporary path with the 20% fade. **[UI]** Tests: draw and release adds a fitted path at the top, selected, tool Move, one undo step; outside start shows the toast and adds nothing; leaving the scene clamps; Shift switches mid-drag and gives two points; hint shown once; zoomed and panned drawing lands in the right place; `pointercancel` drops the draft; other lines fade while drawing and come back after.
  - Covers: R1.1-R1.5, R2.1-R2.8, R7.1-R7.3.
- [x] 8b. UI scale (added by James, 2026-11-24). The editor looked cramped at 100% browser zoom; make 100% look like his 90% reference (`docs/figma/reference-browser-zoom-90.png`). One `UI_SCALE = 0.9` in `src/editor/uiScale.ts` applied with CSS `zoom` to the chrome (panels, bars, sub-tool bar, toasts, zoom box, scene label, sky, graveyard) and the dot grid spacing; 44px click areas kept on screen; Fit leaves at least 48px around the scene. Not changed: the canvas resolution, pointer maths, the export. Measured before and after in `docs/VISUAL_CHECK.md`; screenshots at 1280 x 720, 1440 x 900, 1920 x 1080 and next to the reference. Tests: the scale is set on the root and only on the chrome; 44px on screen; 48px Fit gap; pointer mapping exact; a drawing lands under the pointer; export sizes are the scene size.
- [x] 9. Shape buttons. Enable the four buttons (names, focus ring, 44px): a click adds the shape in the middle at 40% of the shorter side, selected, tool Move, one undo step. **[UI]** Tests: each shape; the row appears at the top of the Motion Stack with its drawing; other paths unchanged; a tiny scene still fits.
  - Covers: R3.1-R3.6, R10.1.
- [x] 10. Move tool: select, box, move, resize. Clicking a line selects its path (top-most wins, hidden skipped); dashed box and corner handle in `DrawLayer`; move and resize gestures; arrow keys on the box. **[UI]** Tests: R4 and R6 in full; each drag one undo step; the box is not in the export; pauses and object sizes unchanged.
  - Covers: R4.1-R4.3, R6.1-R6.6, R10.4.
- [x] 11. Editing points (Figma 07). Points and handles of the selected path in `DrawLayer`; drag points and handles; Alt-click corner/smooth; Alt-drag a handle breaks the pair; Delete and Backspace remove the selected point; Escape clears; Tab and arrow keys on points. **[UI]** Tests: R5 in full; each drag one undo step; the point selection survives undo when the point still exists; pause fractions stay; shapes edit the same way; focus rings and 44px targets.
  - Covers: R5.1-R5.10, R9.3.
- [x] 12. Sub-tool bar (Figma 11). `SubToolBar` from the list in `subTools.ts`, icons exported from Figma (137:2557, 137:2563, 137:2569), tooltip with no key badge, orange active state, disabled states; Add point with the ghost "+", Remove point, Pause point using the existing markers and Pause card; dragging off while a sub-tool is on. **[UI]** Tests: the bar shows only with a selected path and no draft; every R8 criterion; one undo step each; the new pause is sorted into `pauses` and selected; clicking the selected marker removes it; adding a fourth sub-tool to the list shows it with no change to the bar.
  - Covers: R8.1-R8.8.

- [x] 12b. Lift-and-move reordering in the Motion Stack (added by James, 2026-11-24, from his prototype). A lifted copy of the row follows the pointer on the top layer (position fixed), scaled 1.04 and tilted -2 degrees with a deep shadow; the row's own place becomes an empty slot and the other rows slide (150 ms) to open the slot where it will land; on release the order changes at once (canvas order too, one undo step) and the copy settles into the slot in 180 ms ease-out. Reduced motion: no tilt, scale, slide or settle. Keyboard reordering unchanged. Tests: drop order (DOM and a property test of the slides), lift, settle, reduced motion. Screenshot `docs/figma/build-stack-lift-mid-drag.png`.

- [x] 12c. Clicking away unselects (added by James, 2026-11-24). With Move, a click on empty scene or empty workspace unselects the path (row outline, box, points, handles and sub-tool bar go); a click on a moving object selects its path; panels and bars never unselect; Escape unselects when nothing is dragged; not an undo step. Tests in `Unselect.test.tsx`; older tests that expected "keeps the path" updated.
  - Covers: R4.2, R4.4.

## Phase 4: Finish
- [x] 13. Whole-flow tests and export proof. One test that draws freehand, adds a shape, edits points, adds a point, removes a point, adds a pause, moves and resizes, then undoes every step back to the first document and redoes to the last (exact). A scene with `source` data and the same scene without it give identical frames in the preview and in MP4 and GIF export. The Spec 2 accessibility tests cover the new controls. **[PBT]** random sequences of actions: undo all equals the first document.
  - Covers: R9.2, R9.3, R10.2.
- [x] 14. Visual check, docs and pull request. **[UI]** Side-by-side screenshots against frames 07 and 11 and the Tools panel at 1440 x 1024 and about 1430 x 757, saved in `docs/figma/`; `docs/VISUAL_CHECK.md` (Text tile and Direction shown in Figma are Spec 4; the toasts have no Figma frame); `docs/DECISIONS.md`; `docs/SPEC3_NOTES.md` (Spec 4: objects, Text, Direction); `KIRO_USAGE.md` and `BUILD_LOG.md`; `npm run check`; push and open the pull request; report the PR number. Do not merge unless James asks.
  - Covers: all.
