# Tasks: Objects, scenes, start screen and export (Spec 4)

Implements `requirements.md` and `design.md`. Tasks run in order, each with its own tests. Commits are named `Spec 4 Task N: ...`, on branch `spec4-objects-scenes-export`, committed locally; pushed only when James says so.

Marks: **[PBT]** property tests; **[UI]** read the Figma nodes first, export pictures from Figma, end with the side-by-side check at 1440 x 1024 and about 1430 x 757 (differences in `docs/VISUAL_CHECK.md`).

After every task: `npm run check`, tick the task, update `docs/BUILD_LOG.md` (and KIRO_USAGE, DECISIONS, CHALLENGES when they apply), commit locally. James answered the open questions on 2026-11-25 (see `requirements.md`).

## Phase 1: Engine and render
- [x] 1. Direction. `MotionSettings.direction`; backward runs from the end, pauses keep their places. **[PBT]** backward equals forward on the reversed path; pauses hold at the same points; forward is unchanged (all Spec 1 tests pass). R6.2, R6.3.
- [x] 2. Per-object rotation and face direction, and the new shapes. `MotionObject.rotation`, `.faceDirection`; shape `height` (oval, rectangle) and Triangle; drawn in `drawObject`; old scenes unchanged. Render tests. R4.4, R4.5, R5.2, R5.4.
- [x] 3. Scene background fill: colours and linear gradients, drawn by `renderScene`. **[PBT]** preview and export draw the same; a plain colour draws as before. R7.3.

## Phase 2: Store
- [x] 4. Project and scenes. `Project`, scene ids and names, `currentSceneId`, history per scene, `switchScene`, `addScene`. The editor store API keeps working on the current scene. **[PBT]** edits in one scene never change another; undo all in a scene gives its first state. R8.1, R8.5, R8.6.
- [x] 4b. Simpler paths and pause points (James, 2026-11-25) **[UI]**: no editable points (box only), sub-tool bar with Pause point only, x badge on a hovered marker removes it, selected marker #1E1B4B with no ring, typeable seconds 0-600 with decimals, full-width tool rows. Tests updated and added. R12.
- [x] 4c. One panel about one thing (James, 2026-11-25, Figma 262:598) **[UI]**: the Path panel replaces the Path, Feel and Motion Panel cards (header with the summary; Objects, Feel, Speed; "More options" with Spacing, Smoothness, Direction, Loop, Back and forth, Show line while editing; open or closed per project); the pause point popover under the marker ("Pause here" stepper, "Each object" view with a typeable stepper per object, "Use the same time for all"; Escape or a press outside closes it) in place of the Pause card; the sub-tool tooltip only on hover or keyboard focus. R13.1-R13.4, R13.7, R6. Tests added.
- [x] 4d. Selection box from Figma 03 (18:5177-18:5181) **[UI]**: rounded 6 px, 1.5 px #6B3FD8, four 9 x 9 #17121F corner handles; scale and rotate unchanged. R14.1.
- [x] 4e. Object names **[UI]**: `name` on objects; `nameFromFileName`, `nextShapeName`, `textName`, `objectNames` in `editor/objectLabel.ts`; replacing a picture renames it; one line with "...", no tooltip. Tests incl. property tests. R14.2, R14.3.
- [x] 4f. Fewer words **[UI]** (James, 2026-11-25): no "0 s means it passes without stopping" in the pause popover; no "3 objects · plays for 6 s" under the path name. R13.1, R13.4.
- [x] 4g. Simpler left panel **[UI]** (Figma 271:2605, 273:5764): tool rows with V and P (keys work), "Or start from a ready-made path" with tooltips, "Paths" list with thumbnails, names, rename by double-click or F2 (`Path.name`, `renamePath`), dots and eye on hover, hidden and selected looks, the "No paths yet" card. product.md and design.md updated. R15.
- [x] 4h. No helper line under "Show line while editing" in More options. R13.2.
- [x] 4i. Pause popover in one step **[UI]** (Figma 276:2511): "All objects" row ("–" when times differ; typing gives everyone that time), a row per object, no second view, back arrow or "Use the same time for all"; one object or none: the single stepper; more than 5 objects scroll. `setPauseAll` replaces `setPauseDefault` and `samePauseForAll`. R13.3, R13.4.
- [x] 4j. "No paths yet" card matched to Figma 273:5764 (32 px wrapper, 216 wide, title at 88 px, text box 16/8 with 14/16 text); keyboard sizing and turning edits for objects (`editor/draw/objectKeys.ts`, tests); wiring stays in task 7. R4.8, R15.6.
- [x] 4k. Left panel matched to Figma 275:21401 **[UI]**: padding 12/12/6/12, a line above and below "Preset paths", Paths list 230 wide, row gaps 4 and 8, the selected row's line only when selected; presets Line, Arc, Circle, Spiral with names under the tiles and full-name tooltips; Square and Star presets removed from the code, spec and tests. R15.2, R15.5.
- [x] 4l. Canvas changes (James, 2026-11-25; Figma 03 and 11 updated): every corner handle resizes (opposite corner fixed, objects scale with the path), just outside any corner rotates; no start or end dots on path lines; path lines 2.1 px (30% thinner); selection box and handles black, handles 7 x 7. R14.1, R14.5.
- [ ] 5. Objects in the store: `addObject` (end of the train, selected, named with `nameFromFileName` or `nextShapeName`), `removeObject`, `updateObject` (clamped), `selectedObjectId`. One undo step each. R3.5, R3.6, R4.1.

## Phase 3: Editor UI
- [ ] 6. Add tiles in the Objects section of the Path panel **[UI]** (Figma 262:3972): Image (file picker, picture kept in the browser), Shape, Text; the x removes; rows of four, up to 12. R3.
- [ ] 7. Selecting an object on the canvas and its box with corner handles **[UI]** (Figma 03), the same look as the path box (R14.1). This is the only way to size and turn an object: drag a corner to resize (a picture keeps its proportions; a shape stretches), any of the four corners, the opposite one fixed, move just outside a corner and drag to rotate (Shift: 15 degrees); one undo step per drag. Keyboard: + and - bigger and smaller, [ and ] turn left and right, one undo step per press (the edits `nudgeObject` and `objectKeyFor` are built and tested; wire them to the selected object here). R4.1, R4.3, R4.4, R4.6, R4.7, R4.8, R5.2.
- [ ] 8. Image card **[UI]** (Figma 272:2511): the object's name as the title, renamed by double-click (R14.4); Replace Image, "Turn with the path" ("Faces the way it moves"), Remove from path; no size or rotate fields, no "More options". Above it, 8 px apart, the separate "‹ Path n" button (269:2547) that goes back to the Path panel. R4.2, R4.5, R4.7, R13.5.
- [ ] 9. Shape card and Text card **[UI]** (Figma 272:2512, 272:2513), each with the "‹ Path n" button above it (R13.5) and the object's name as the title, renamed by double-click (R14.4): Shape: the four shapes with the new Triangle, the swatches, "Turn with the path", Remove; Text: the words, then Font (170 px), size (64 px) and B (44 px) on one row, the swatches, "Turn with the path", Remove; no size or rotate fields; the Font menu (Figma 258:5828): search "Search all Google Fonts", Popular (Inter, Poppins, Bebas Neue, Playfair Display, Pacifico) in their own typeface with the tick, All fonts alphabetical; bundled family list, fonts loaded only when chosen or shown, names in Inter until loaded; new text Poppins Bold; B is disabled for a font with one weight; export waits for fonts and falls back to Inter with a note in the export window; the font is saved with the project. Tests: search, B per font, fallback when a font cannot load, export waits for fonts. R5.
- [x] 10. Direction and "Back and forth": built in task 4c, in "More options" of the Path panel (Figma 262:4060). R6.1, R6.4.
- [ ] 10b. Custom colour picker **[UI]** (Figma 256:5707, 256:5780): the Custom colour swatch (rainbow with a + badge, 36 x 36 like the others) in place of Violet in every colour row; the popover with the saturation and brightness square, hue slider, preview and hex input, and up to 5 recent colours; live updates and one undo step when it closes; Escape or a click outside closes it; arrow keys on the square and the slider; recent colours per project. Tests: hex parsing (3 and 6 digits, with or without #, bad input ignored), colour maths round trip (hex to hue/saturation/brightness and back), one undo step, keyboard, recent list. R7b.
- [ ] 11. Scene card **[UI]** (Figma 01): Width, Height, px, the 14 swatches; shown with nothing selected. Unchanged by R13 (R13.6). R7.

## Phase 4: Scenes, start screen, templates
- [ ] 12. Templates as data: Blank, Product reveal, Price-tag drop, Phone slide-in, Logo pop, for Reel, Post and Wide, pictures exported from Figma. **[PBT]** every template x format is a valid scene with everything inside it. R2.
- [ ] 13. Start screen **[UI]** (Figma 00): formats, Custom size, template cards with hover preview, open a template. R1.
- [ ] 14. New scene window and the Scene picker **[UI]** (Figma 05, 79:7603): create, name, switch; the label above the canvas shows the name. R8.2-R8.4.

- [ ] 15. Autosave: `ProjectStorage` (IndexedDB and in-memory), save at most once a second and on page hide, restore on load (scene on the canvas, pictures), "More options" open or closed (R11.7), new project replaces it, storage failure toast. Tests with the in-memory storage. R11.

## Phase 5: Export
- [ ] 16. Export window **[UI]** (Figma 09, 09b, 09c): settings, GIF fallback, rendering with the cauldron, progress and cancel, done and download; exports the current scene. Tests with fake encoders. R9.

## Phase 6: Finish
- [ ] 17. The demo story end to end (Reel, Product reveal, swap the shoe, export MP4) as a test; accessibility extended to the new controls; side-by-side check of every new screen; docs (`VISUAL_CHECK`, `DECISIONS`, `SPEC3_NOTES` -> what is left, `KIRO_USAGE`, `BUILD_LOG`); decide the 11 unused files with James. R10.
