# Design: Editor screen (shell and right-hand panels)

Implements `requirements.md` in this folder. Rules from `product.md`, `tech.md` and `design.md` (steering). Pictures of the Figma frames are in `docs/figma/`.

## 1. Overview
```
                 +------------------- editor store (Zustand) -------------------+
                 | document: Scene   history: undo[], redo[] (max 50)           |
                 | view: selectedPathId, selectedPause, tool, hiddenPathIds,    |
                 |       playing                                               |
                 +---------------------------------------------------------------+
                    ^ actions                         | scene, view
  panels, rows, bars -+                               v
                                        PreviewCanvas  --- rAF clock (ref, not in store)
                                          renderScene(ctx, scene, t, { showPaths, hiddenPathIds, cache })
                                          + SVG layer: pause markers (click) and selection ring
```
The engine and render code stay as they are, with one change: `renderScene` learns to skip the guide of hidden paths. The editor never edits `engine/` files.

## 2. Files
```
src/
  app/
    main.tsx            routes: "/" editor, "/dev" dev page
    EditorApp.tsx       picks Editor or the small-screen note
  store/
    editorStore.ts      createEditorStore(initial), useEditorStore, actions
    history.ts          pure: push, undo, redo, MAX_HISTORY = 50
    documentEdits.ts    pure edit functions: Scene -> Scene (setSpeed, setPauseSeconds, ...)
    pauseHolds.ts       pure: holdFor(path, pause, objectId), setHold, setPass, normalise
    smoothMap.ts        slider 0-100 <-> smoothness 0-MAX_SMOOTHNESS
  editor/
    Editor.tsx          the shell: grid, panels, bars
    sampleScene.ts      the dev scene's data + 2 sample paths
    TopBar.tsx          Undo, Redo, Export, scene picker
    BottomBar.tsx       wooden bar, Create new scene, Play/Pause
    ToolsPanel.tsx      tools list and shape buttons
    MotionStack.tsx     list of rows
    MotionRow.tsx       one row: drag dots, drawing, eye button
    PathPreviewIcon.tsx the little SVG drawing of a path
    canvas/
      PreviewCanvas.tsx canvas + rAF loop + SVG layer
      useFitScale.ts    fit-to-box maths (pure function fitScale + hook)
      PauseMarkers.tsx  SVG circles and ring
      FeelBadge.tsx
    panels/
      RightPanel.tsx    chooses which cards to show
      PathCard.tsx
      FeelCard.tsx
      PauseCard.tsx
      MotionPanel.tsx
    useKeyboard.ts      Space, Cmd/Ctrl+Z
    editor.css          panel, bar, row styles (design tokens as CSS variables)
    assets/             web reels, wood bar, graveyard, icons (from Figma)
  render/
    renderScene.ts      + hiddenPathIds option, start ring and end dot
  ui/                   existing controls; Toggle gets the Figma switch look if needed
docs/figma/             reference screenshots
docs/VISUAL_CHECK.md    result of the visual check
```
`src/editor/` and `src/store/` were empty, so nothing moves. `src/app/dev/` is untouched.

## 3. State
```ts
// store/editorStore.ts
export type ToolId = 'move' | 'freehand' | 'pen'

export interface PauseSelection { pathId: string; index: number }   // index in path.pauses (sorted order)

export interface ViewState {
  selectedPathId: string | null
  selectedPause: PauseSelection | null
  selectedPauseObjectId: string | null      // the row the stepper edits
  tool: ToolId
  hiddenPathIds: ReadonlySet<string>
  playing: boolean
}

export interface EditorState extends ViewState {
  document: Scene
  undoStack: Scene[]       // oldest first, at most 50
  redoStack: Scene[]
}
```
Rules:
- Only `document`, `undoStack` and `redoStack` change on edits. `ViewState` fields never touch the stacks (R12.5).
- `edit(fn)` runs a pure `Scene -> Scene` function. If the result is deeply equal to the old scene, nothing happens (R12.6). Otherwise the old scene goes on `undoStack`, `redoStack` empties, and the stack is cut to 50.
- Drags: `beginGesture()` remembers the scene before the first change. `edit` calls inside a gesture replace the document but do not push. `endGesture()` pushes the remembered scene once, if the document changed. Sliders call `beginGesture` on pointer down or key down and `endGesture` on pointer up, key up and blur. One-off controls (switches, picks, stepper buttons) call `edit` directly.
- `selectPath(id)` also clears `selectedPause`. `undo` and `redo` keep `selectedPathId` if that path still exists, otherwise pick the first path (or null), and drop a pause selection that no longer exists.
- Time `t` is not in the store. `PreviewCanvas` owns it in a ref and reads `playing` from the store.
- Immutable updates: edit functions return new `Scene`, `Path` and `PausePoint` objects. They never change the old ones (so snapshots stay true).
- `hiddenPathIds` is a `ReadonlySet`. Toggling makes a new Set.

### Pure edit functions (`documentEdits.ts`)
`setSpeed(pathId, v)`, `setSpacing`, `setSmoothness`, `setLoop`, `setReverse`, `setFeel`, `setPauseSeconds(pathId, index, objectId, seconds)`, `setObjectPass(pathId, index, objectId, passes)`, `removePause(pathId, index)`. Each clamps its input (speed and spacing 0-100, smoothness 0-0.99, seconds 0.5-10 in steps of 0.5), ignores unknown ids, and returns the same scene object when nothing changes.

### Pause holds (`pauseHolds.ts`)
```ts
holdFor(pause: PausePoint, objectId: string): { stops: boolean; seconds: number }
```
Follows the rule in `tech.md`: no override means stop for `pause.seconds`; `{stops:false}` means pass; `{stops:true, seconds}` means own hold. `normalise(pause)` drops overrides that equal the default (`stops:true` with no seconds or the same seconds). The card reads rows through `holdFor`, and a test compares it with the engine's own timeline (`timelineAt`, `cycleLengthMs`) so the card can never disagree with what plays.

## 4. Render change
`RenderOptions` gets `hiddenPathIds?: ReadonlySet<string>`. In `renderScene`, for each path the guide (`drawPathGuide`: line, pause markers and labels) is drawn only when `showPaths` is true and the id is not hidden. The object loop is not touched, so poses and draw calls for objects are identical. The guide also gets the Figma start ring (hollow) and end dot (filled) in the path colour. Export calls with `showPaths: false` and no hidden set, so its output does not change (existing tests cover this and one more is added).

The selected pause point gets its ring in the SVG layer, not in the canvas, because it is an editing mark (`tech.md`).

## 5. Canvas
- `fitScale(scene, box)` returns `min(box.w / scene.width, box.h / scene.height)`, never above 1. The canvas gets `scene * scale` CSS pixels and the same times `devicePixelRatio` real pixels.
- The loop: on each animation frame, `t = advanceTime(t, dt, playing)` (existing helper in `app/dev/playback.ts`, which moves to `src/render/playback.ts` in task 6 so the dev page and the editor share it), then `renderScene`. Paused redraws only when something changed (scene, selection, hidden set, size). The `PoseCache` is recreated when the scene object changes.
- Press Play on a finished no-loop scene: `timeOnPlay` (existing helper).
- SVG layer: same size as the canvas, `viewBox` = scene size. One `<circle>` per pause point of each visible path, radius 24 scene units (bigger invisible hit circle so the on-screen target is at least 44px), `role="button"`, `tabIndex=0`, label "Pause point 1 of 2 on Path 1". Enter or Space selects it. The selected one gets a ring in indigo.
- Click on the empty canvas clears `selectedPause`.
- Preview box: the centre area between the side panels, at most 760 x 540. The Figma wide scene (658 x 370) fits at scale 1; the Reel dev scene is scaled down to about 0.28.

## 6. Panels
All panels are `#1C1917` with 20px corners and the Figma shadow, 320px wide at the right and 225px wide at the left.

**Right panel** (`RightPanel.tsx`), top to bottom, when a path is selected:
1. `PathCard`
2. `PauseCard` if a pause is selected, otherwise `FeelCard`
3. `MotionPanel`

No path selected: a short card "Pick a path to change how it moves."

**PathCard**: title, "Add Motion Object" label, a grey tray with object tiles (picture, or a drawn shape, or the text) and two dashed add tiles ("Image", "Shape", disabled), then "Spacing" and the slider. Object tiles show the Figma remove mark, disabled.

**FeelCard**: 2 x 2 grid of options, each with a small curve drawing, a name and a line of text. The picked one is indigo. `role="radiogroup"` with arrow keys.

**PauseCard**: header icon (indigo circle with bars) and "Pause point". A list of rows (picture, name, chip). Selected row has a 2px indigo outline. Under the list: stepper, five quick picks, then a text button "Let <name> pass" or "Make <name> stop", and a red "Remove pause point" button. When the selected object passes, the stepper and picks are disabled and read "<name> passes here".

**MotionPanel**: icon and title, Smoothness and Speed sliders, then a lighter drawer below with Loop and Reverse switches (Figma shape).

**Slider look**: the Figma slider has no number. The shared `Slider` shows a value, so the panels pass a `hideValue` prop (added in task 1, off by default so the dev page is unchanged), and the value goes in `aria-valuetext`.

## 7. Left panel
`ToolsPanel`: title, three tool rows (icon + name), a divider, four shape buttons in `#EFE9E1` squares. Tool rows are `role="radio"` in a radiogroup (arrow keys, one tab stop).
`MotionStack`: title and rows. `MotionRow` is a `div` with two controls: the row button (select the path, label "Path 1, selected") and the eye button. Drag dots are decoration only (`aria-hidden`).
Row colours: selected white, others grey (`#8B8681`-like from Figma 02, read exactly in task 11). Hidden: the drawing at 15% opacity and the outline eye-closed icon.
The eye button is 44 x 44 inside a 48px row, `aria-pressed` true when hidden, name "Hide path" when visible and "Show path" when hidden, pressed border `#4F46E5`.

## 8. Bars
`TopBar`: a dark pill (`#1C1917`) with two cream round buttons (Undo, Redo), a divider, then an inner pill with Export (indigo, rocket icon) and the scene picker ("Scene 1" with a chevron). The last two are disabled with "Coming soon".
`BottomBar`: the crooked wood image with two web reels, "Create new scene" (cream, disabled) and the round indigo Play button (Pause icon while playing). The wood and reels come from Figma assets (task 9). The graveyard is a separate full-width SVG behind everything.
Decorative animation (bats, reel sway) uses CSS and stops under `prefers-reduced-motion`.

## 9. Figma vs steering `design.md`: conflicts and choices
| # | Topic | Figma | design.md | Choice in this spec |
|---|---|---|---|---|
| 1 | Pause marker colour | Indigo circle with pause bars, ringed when selected (11) | Orange marker | Keep the existing orange canvas marker (design.md). Selection ring is indigo (Figma). **Ask James.** |
| 2 | Pause label | "Pause · 2 stop" (count of objects that stop) | "Pause 1.5s" | Keep the existing "Pause 1.5s" for now. **Ask James.** |
| 3 | Path line colour | Purple `#6b3fd8` ("accent/wisp") | Indigo `#6366F1` | design.md (explicit). **Ask James.** |
| 4 | Pause card contents | Rows, stepper, five picks. No position text, no Remove link | Adds "where it is on the path" and a red Remove link | Keep Remove (no other way to delete a stop in this spec). Leave out the position text. |
| 5 | Pause card place | Replaces the Feel card (11 has no Feel card) | "Between Path and Motion" | Same thing: shown between Path and Motion, in place of Feel. |
| 6 | Feel card | Present in 08, absent in 02, 03, 11 | In the right panel list | Include. In your scope list it was not named, but it is MVP item 6 and Figma 08 shows it. |
| 7 | Motion Stack row colours | Screens 02/03/08/11: selected white, others grey. Component set: light grey, and a blue tint | Not stated | Follow the screens. Use the component set only for the eye icons and the 15% fade. **Ask James.** |
| 8 | Face Direction | Yes/No in the Image card (03), not in the Motion panel | Not stated | Not in this spec. Value stays as is. |
| 9 | Danger red | Pink button `#FCA5A5`-like with dark red text (03, Remove from path) | No danger colour; the off-palette reds are open since Task 23 | Read the exact values from Figma in task 15 and add them to steering `design.md` as the danger colours. **Ask James.** |
| 10 | Top bar | Light and dark variants in Components | Not stated | Dark, as in the screens. |
| 11 | Ghost trail | Faded copies of objects behind the moving one (02, 03, 08) | Not stated | Not built. It would change the shared render and the export. **Ask James.** |
| 12 | Hit target | Eye icon about 20px | 44px target | 44px target around the icon. |

## 10. Tests
Test files sit next to the code. Component tests use `jsdom` and `@testing-library/react` (added as local dev dependencies in task 1; each test file opts in with a `// @vitest-environment jsdom` comment, so the existing tests are unaffected).

Property tests (fast-check) and what they guard:
| Property | File |
|---|---|
| Any set of hidden paths: no guide drawn for them, object draw calls equal to the all-visible run, export render unchanged | `render/hiddenPaths.test.ts` |
| Eye twice = same set; eye on one path leaves the others alone; selecting, tool and eye never change the history | `store/editorStore.test.ts` |
| Any list of edits: undo all = first document, redo all = last; stack at most 50; no-change edits add no step; a drag adds exactly one step | `store/history.test.ts`, `editorStore.test.ts` |
| Spacing, speed, smoothness, seconds stay in range; slider to value round trip; engine receives the stored value | `store/documentEdits.test.ts`, `smoothMap.test.ts` |
| Pause card rows equal the engine's stop or pass answer; no override equals the default; total time = moving + holds | `store/pauseHolds.test.ts` |
| Fit scale keeps proportions and stays in the box; click maps back to scene position | `editor/canvas/useFitScale.test.ts` |

Component tests: top bar buttons enabled or disabled by history; tool choice; row click selects; eye button name, pressed state and 15% class; Path card slider updates the store; Feel choice; Pause card rows, stepper limits, picks, pass and stop, remove; Motion panel switches; right panel shows Path, Feel, Motion (pause: Path, Pause, Motion); play and Space; narrow-window note; no banned words in the editor's text.

Selection test required by `tech.md` ("finishing a path selects it"): the store has `addFinishedPath(path)` already in the first task as a small action used later by drawing specs. It adds the path and selects it in the same call; one test covers it. (No drawing UI here.)

## 11. Risks
- Slider drags can flood history. Gestures (section 3) handle it and have a property test.
- Reel scenes are tall, so the canvas is small in the Figma layout. The box is capped, not stretched.
- The export render must not change. The existing determinism tests run in the render change task, and a new one checks the hidden set has no effect on `showPaths: false`.
- jsdom has no layout, so sizes cannot be tested there. The visual check task covers sizes in a real browser.
