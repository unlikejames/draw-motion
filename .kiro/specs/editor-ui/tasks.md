# Tasks: Editor screen (shell and right-hand panels)

Implements `requirements.md` and `design.md` in this folder. Tasks run in order. Each task ships with its own tests.

Marks: **[PBT]** = the task includes property-based tests (fast-check). `R6.4` = Requirement 6, criterion 4. This spec numbers its tasks from 1 again, and commits are named `Spec 2 Task N: ...`.

After every task (steering rule `documentation.md`): run `npm run check`, tick the task here, update `docs/BUILD_LOG.md` and, when they apply, `docs/KIRO_USAGE.md`, `docs/DECISIONS.md`, `docs/CHALLENGES.md`, then commit locally. Hooks run the matching tests after writes to `src/engine`, `src/render` and `src/export`. If a property test finds a real bug, log it in `docs/CHALLENGES.md`.

Open questions (see the spec summary): the path colour (task 6), the pass and stop button (task 14) and the danger colours (task 15). Each has a default in `design.md` section 9, so no task is blocked.

## Phase 1: Tooling and store
- [ ] 1. Test tooling and tokens. Add `jsdom`, `@testing-library/react` and `@testing-library/user-event` as local dev dependencies (no global installs). Add `src/editor/editor.css` with design tokens as CSS variables (colours, radii, shadows from `design.md` and Figma variables: `#1C1917`, `#404040`, `#6366F1`, `#4F46E5`, `#F97316`, `#EFE9E1`, `#A8A29E`). Give `Slider` a `hideValue` prop (off by default). One smoke component test with `// @vitest-environment jsdom`. Check the existing 301 tests still pass.
  - Done when: `npm run check` passes and a component test renders and clicks a button.
- [ ] 2. History and editor store. `store/history.ts` (push, undo, redo, `MAX_HISTORY = 50`), `store/editorStore.ts` (document, stacks, view state, `edit`, `beginGesture`, `endGesture`, `undo`, `redo`, `selectPath`, `selectPause`, `setTool`, `toggleHidden`, `setPlaying`, `addFinishedPath` which adds a path and selects it in the same call). **[PBT]** undo all = first, redo all = last; stack at most 50; no-change edits add no step; a drag adds one step; selection, tool, eye and playing never touch the stacks; eye twice = same set; eye on one path leaves others alone. Test for `tech.md`: finishing a path selects it in the same action.
  - Covers: R4.6, R5.7, R6.2, R6.8, R12.1-R12.7.
- [ ] 3. Document edits. `store/documentEdits.ts` and `store/smoothMap.ts`: `setSpeed`, `setSpacing`, `setSmoothness`, `setLoop`, `setReverse`, `setFeel`, `removePause`, and the slider-to-smoothness map (0-100 to 0-0.99). Pure, immutable, clamped, same object when nothing changes. **[PBT]** results always in range; the engine reads back exactly the stored value; slider round trip within 0.01; input scene never changed.
  - Covers: R8.3, R11.2-R11.4, R12.7, R12.9.
- [ ] 4. Pause holds. `store/pauseHolds.ts`: `holdFor`, `setHold`, `setPass`, `makeStop`, `normalise`. **[PBT]** holds stay within 0.5-10; no stored override equals the default; for random override maps the card's stop or pass equals the engine's (`timelineAt`) result; total trip time = moving time + sum of holds; `normalise` does not change the timeline.
  - Covers: R10.2, R10.5, R10.6, R10.9.
- [ ] 5. Sample scene and routes. `editor/sampleScene.ts` (the dev scene's path, objects and pause, plus two small sample paths with one shape each, all with the same size). `app/main.tsx` routes `/` to the editor and `/dev` to the dev page; `EditorApp` shows the small-screen note under 1280px. Tests: the sample scene is a valid `Scene` (every object's `pathId` exists, ids unique); `/dev` still renders.
  - Covers: R1.1, R1.4, R1.5, R1.6.

## Phase 2: Render and canvas
- [ ] 6. Render: hidden paths and path marks. In `render/renderScene.ts` add `hiddenPathIds`, skip the guide (line, pause markers, labels) for hidden paths, and draw the Figma start ring and end dot. Move `advanceTime`, `isFinished`, `timeOnPlay` from `app/dev/playback.ts` to `render/playback.ts` and re-export from the dev file. Path colour stays `#6366F1` unless James picks the Figma purple. **[PBT]** for any scene and hidden set: no guide strokes for hidden paths, object draw calls identical to the all-visible run, `showPaths: false` output identical with or without a hidden set, hidden set order does not matter. Run the existing render and export tests (hook does this).
  - Covers: R6.4-R6.6, R7.2.
- [ ] 7. Preview canvas. `editor/canvas/PreviewCanvas.tsx`, `useFitScale.ts`, `PauseMarkers.tsx`, `FeelBadge.tsx`: canvas with the rAF loop (time in a ref), one `PoseCache` per scene object, redraw when paused and something changes, SVG layer with clickable pause markers and a selection ring, "Scene 1" label above, Feel badge at the top right. Pictures from the existing image store with the sample picture loaded as on the dev page. **[PBT]** fit scale keeps proportions and stays in the box; click maps back to scene position within 1px. Component tests: clicking a marker selects the path and the pause point; clicking empty canvas clears the pause selection; keyboard Enter on a marker selects it; a missing picture does not throw.
  - Covers: R7.1-R7.9.

## Phase 3: Shell
- [ ] 8. Shell layout and look. `editor/Editor.tsx` and styles: #404040 page, graveyard SVG along the bottom, left column, centre area, right column at the Figma positions. Export the graveyard, web reels and wood from Figma (frames 02 and Components) with the Figma tools into `src/editor/assets/`. Test: the shell renders all regions; no text outside the plain-words list.
  - Covers: R1.2, R1.3, R13.3, R13.4.
- [ ] 9. Top bar and bottom bar. `TopBar.tsx` (Undo, Redo from the store, Export and Scene 1 picker disabled with tooltip), `BottomBar.tsx` (wood bar, "Create new scene" disabled, Play and Pause button), `useKeyboard.ts` (Space, Cmd or Ctrl + Z and Shift + Z, ignored while a text field has focus). Tests: buttons disabled when stacks are empty; Undo and Redo change the document; Play toggles `playing` and the icon; Space and keyboard shortcuts; a finished no-loop scene restarts on Play.
  - Covers: R2.1-R2.4, R3.1-R3.6, R12.8.
- [ ] 10. Tools panel. `ToolsPanel.tsx`: Move, Freehand, Pen as a radio group (Move white, Freehand indigo, Pen orange), four disabled shape buttons. **[PBT]** after any sequence of tool choices exactly one tool is active and history is unchanged. Component tests for state, colours (class names), arrow keys and the tooltip on shapes.
  - Covers: R4.1-R4.6.
- [ ] 11. Motion Stack with eye toggle. `MotionStack.tsx`, `MotionRow.tsx`, `PathPreviewIcon.tsx` and the eye icons (visible, outline eye-closed) from the "Motion Path row (with eye)" component set. Read the row colours and sizes from Figma at the start of the task. Component tests: one row per path in scene order; click selects; selected row white; eye button name, `aria-pressed`, pressed border class, 44px target class; hidden row drawing has the 15% opacity class; hidden path is not drawn on the canvas but its objects still move (preview test with a fake context); empty stack shows the empty card. **[PBT]** for random hidden sets the rows' state equals the store's set.
  - Covers: R5.1-R5.6, R6.1-R6.3, R6.7.

## Phase 4: Right panel
- [ ] 12. Path card. `panels/PathCard.tsx` and `panels/RightPanel.tsx` (choose cards; "Pick a path" card when none selected): object tiles (picture, shape, text), disabled add tiles and remove marks, Spacing slider with gesture handling and `aria-valuetext`. Tests: tiles match the path's objects in train order; slider updates the store and the preview; one drag = one undo step; no card without a selected path. **[PBT]** any input leaves spacing within 0-100.
  - Covers: R8.1-R8.5, R11.6.
- [ ] 13. Feel card. `panels/FeelCard.tsx`: four options with curve drawings and Figma text, radio group, current feel indigo, Feel badge updates. Tests: choice sets the feel through the store; card hidden while a pause is selected; wording check (no "easing", "keyframe", "Bézier").
  - Covers: R9.1-R9.4.
- [ ] 14. Pause point card. `panels/PauseCard.tsx`: object rows with chips (no Passes chip), selected row outline, stepper (0.5 to 10, step 0.5), five quick picks, pass and stop button, Remove pause point button. Tests: rows in train order with the right chips; stepper limits; picks; own hold stored as override and dropped when equal to the default; pass and stop buttons; remove clears the selection; every change is one undo step; the preview holds as the engine says. Needs James's answer on the pass and stop button.
  - Covers: R10.1-R10.9.
- [ ] 15. Motion panel and danger colours. `panels/MotionPanel.tsx`: Smoothness and Speed sliders, Loop and Reverse switches in the lighter drawer, gestures, no Face Direction. Read the danger colours from Figma (`get_variable_defs` on 18:3679) and use them for "Remove pause point"; add them to steering `design.md` once James agrees. Tests: each control updates the store and the preview; one drag = one step; switch labels. **[PBT]** smoothness and speed stay in range for any input.
  - Covers: R11.1-R11.7.

## Phase 5: Polish and checks
- [ ] 16. Accessibility and reduced motion. Check every control has a name, a visible focus ring, a 44px target and works by keyboard (tab order: left panel, top bar, canvas markers, right panel, bottom bar). Add the reduced-motion rule for bats and reels. Tests with `getByRole` for every control; a test that reads `editor.css` for the focus rule and the 44px rule (as `ui.test.tsx` does). The `accessibility-check` and `ui-words-check` hooks must report nothing.
  - Covers: R13.1-R13.5.
- [ ] 17. Visual check against Figma. Run `npm run dev`, open the editor at 1440 x 1024 with the browser tool, take a screenshot of each state and compare it with the saved Figma screenshot in `docs/figma/`, panel by panel: Tools, Motion Stack (all four row states), top bar, bottom bar, Path card, Feel card (frame 08), Pause card (frame 11 without the sub-tool bar), Motion panel, canvas with the Feel badge. Measure positions and sizes with the page's own measurements against the Figma frame numbers (left panel at 16,16 and 225 wide; right panels at 1104 and 320 wide; scene 658 x 370 at 391,311 for a wide scene). Write `docs/VISUAL_CHECK.md` with one row per panel: match, or what differs and why. Fix the small differences. List the rest for James.
  - Covers: R14.1-R14.3.
- [ ] 18. Final pass. `npm run check` clean; counts of tests and property tests; docs up to date (BUILD_LOG, KIRO_USAGE counts, DECISIONS, CHALLENGES); every task above ticked; a short report for James with test counts, property-test catches and the commit list. Do not start Spec 3.
  - Covers: all.
