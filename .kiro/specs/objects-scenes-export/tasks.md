# Tasks: Objects, scenes, start screen and export (Spec 4)

Implements `requirements.md` and `design.md`. Tasks run in order, each with its own tests. Commits are named `Spec 4 Task N: ...`, on branch `spec4-objects-scenes-export`, committed locally; pushed only when James says so.

Marks: **[PBT]** property tests; **[UI]** read the Figma nodes first, export pictures from Figma, end with the side-by-side check at 1440 x 1024 and about 1430 x 757 (differences in `docs/VISUAL_CHECK.md`).

After every task: `npm run check`, tick the task, update `docs/BUILD_LOG.md` (and KIRO_USAGE, DECISIONS, CHALLENGES when they apply), commit locally. Waits for James's answers to the open questions in `requirements.md` before the tasks they touch (marked "needs answer").

## Phase 1: Engine and render
- [ ] 1. Direction. `MotionSettings.direction`; backward runs from the end, pauses keep their places. **[PBT]** backward equals forward on the reversed path; pauses hold at the same points; forward is unchanged (all Spec 1 tests pass). R6.2, R6.3.
- [ ] 2. Per-object rotation and face direction (needs answer 4). `MotionObject.rotation`, `.faceDirection`; drawn in `drawObject`; old scenes unchanged. Render tests. R4.4, R4.5, R5.
- [ ] 3. Scene background fill: colours and linear gradients, drawn by `renderScene`. **[PBT]** preview and export draw the same; a plain colour draws as before. R7.3.

## Phase 2: Store
- [ ] 4. Project and scenes (needs answer 2). `Project`, scene ids and names, `currentSceneId`, history per scene, `switchScene`, `addScene`. The editor store API keeps working on the current scene. **[PBT]** edits in one scene never change another; undo all in a scene gives its first state. R8.1, R8.5, R8.6.
- [ ] 5. Objects in the store: `addObject` (end of the train, selected), `removeObject`, `updateObject` (clamped), `selectedObjectId`. One undo step each. R3.5, R3.6, R4.1.

## Phase 3: Editor UI
- [ ] 6. Path card add tiles **[UI]** (Figma 07, 11): Image (file picker, picture kept in the browser), Shape, Text; the x removes; rows of four, up to 12. R3.
- [ ] 7. Selecting an object on the canvas and its box with corner handles **[UI]** (Figma 03); drag a corner to resize (proportions kept, one undo step). R4.1, R4.6, R4.7.
- [ ] 8. Image card **[UI]** (Figma 03): Replace Image, Width, Height, px, Rotate, Face Direction, Remove from path. R4.2-R4.5.
- [ ] 9. Shape card and Text card **[UI]** (needs answer 1). R5.
- [ ] 10. Direction in the Motion panel **[UI]** (Figma 07, 11). R6.1.
- [ ] 11. Scene card **[UI]** (Figma 01; needs answer 5): Width, Height, px, the 14 swatches; shown with nothing selected. R7.

## Phase 4: Scenes, start screen, templates
- [ ] 12. Templates as data: Blank, Product reveal, Price-tag drop, Phone slide-in, Logo pop, for Reel, Post and Wide, pictures exported from Figma. **[PBT]** every template x format is a valid scene with everything inside it. R2.
- [ ] 13. Start screen **[UI]** (Figma 00): formats, Custom size, template cards with hover preview, open a template. R1.
- [ ] 14. New scene window and the Scene picker **[UI]** (Figma 05, 79:7603): create, name, switch; the label above the canvas shows the name. R8.2-R8.4.

## Phase 5: Export
- [ ] 15. Export window **[UI]** (Figma 09, 09b, 09c): settings, GIF fallback, rendering with the cauldron, progress and cancel, done and download; exports the current scene. Tests with fake encoders. R9.

## Phase 6: Finish
- [ ] 16. The demo story end to end (Reel, Product reveal, swap the shoe, export MP4) as a test; accessibility extended to the new controls; side-by-side check of every new screen; docs (`VISUAL_CHECK`, `DECISIONS`, `SPEC3_NOTES` -> what is left, `KIRO_USAGE`, `BUILD_LOG`); decide the 11 unused files with James. R10.
