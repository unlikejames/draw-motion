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
`setSpeed(pathId, v)`, `setSpacing`, `setSmoothness`, `setLoop`, `setReverse`, `setFeel`, `setPauseSeconds(pathId, index, objectId, seconds)`, `removePause(pathId, index)`. Each clamps its input (speed and spacing 0-100, smoothness 0-0.99, seconds 0-10 in steps of 0.5), ignores unknown ids, and returns the same scene object when nothing changes.

### Pause holds (`pauseHolds.ts`)
```ts
holdFor(pause: PausePoint, objectId: string): number   // seconds, 0 = passes
setHold(pause: PausePoint, objectId: string, seconds: number): PausePoint
```
The engine rule from `tech.md` is unchanged: no override means stop for `pause.seconds`; `{ stops: false }` means pass; `{ stops: true, seconds }` means own hold. The card has one number per object and maps it like this:
- `holdFor`: no override gives `pause.seconds`; `stops: false` gives 0; `stops: true` gives `seconds ?? pause.seconds`.
- `setHold`: clamp to 0-10 and round to 0.5; 0 writes `{ stops: false }`; a value equal to `pause.seconds` removes the object's override; anything else writes `{ stops: true, seconds }`. Empty `overrides` is dropped.
There is no separate stop or pass switch. The card reads rows through `holdFor`, and a test compares it with the engine's own timeline (`timelineAt`, `cycleLengthMs`), so the card can never disagree with what plays.

## 4. Render change
`RenderOptions` gets `hiddenPathIds?: ReadonlySet<string>`. `renderScene` first takes `withoutHidden(scene, hiddenPathIds)` (in `render/scene.ts`), which drops the hidden paths and every object on them, then draws that scene. A hidden layer therefore draws nothing: no line, no pause markers, no objects, in the preview and in the export. The export code (Specs 3 and 4) calls the same function with the editor's hidden set. The pause marker becomes indigo `#6366F1` (a circle with white pause bars and a white rim) and the "Pause 1.5s" text label is removed: the canvas shows no pause text at all. The object loop is not touched, so poses and draw calls for objects are identical. The guide also gets the Figma start ring (hollow) and end dot (filled) in the path colour. Export calls with `showPaths: false` and no hidden set, so its output does not change (existing tests cover this and one more is added).

The selected pause point gets its ring in the SVG layer, not in the canvas, because it is an editing mark (`tech.md`).

## 5. Canvas, zoom and pan
- **Workspace.** `.dm-workspace` fills the whole window behind the panels (the grid and the graveyard are behind it). It holds one canvas the size of the window, the "Scene 1" label, the pause marker layer and the zoom readout. The panels and bars sit above it with a higher z-index.
- **View** (`canvas/view.ts`, pure): `{ scale, x, y }`. A scene point p is drawn at `(p.x * scale + x, p.y * scale + y)`. `fitView(scene, region)` centres the scene and its label (23px) in the free area between the bars and never draws it bigger than Figma (658 / 1920 = 34.3%). `zoomAt(view, factor, anchor)` keeps the point under the anchor fixed and clamps the scale to 10%-800%. `panBy`, `screenToScene`, `sceneToScreen`, `wheelFactor`, `gridValues`. The store keeps `view: View | null`; null means fit, which follows the window size. View state: not in undo, not in the export.
- **Input.** Cmd or Ctrl + wheel (a trackpad pinch arrives as Ctrl + wheel) zooms around the pointer; a plain wheel or scroll pans; Cmd or Ctrl + plus, minus step by 1.25 around the centre of the free area; Cmd or Ctrl + 0 fits. Hold Space for the hand tool and drag to pan (the middle button works too); a tap on Space (no drag) plays or pauses.
- **What never scales.** The canvas draws the scene with the view. The guide (line, start ring, end dot, pause marker) is sized in screen pixels (`guideScale`), the pause marker layer is an SVG in screen pixels (22px click radius at every zoom), and the dot grid keeps its 2px dots; only the grid's spacing and position follow the view (`gridValues`: at fit they are 1, 0 and 0).
- **Drawing.** `paintPreview` clears the whole canvas, then `renderScene` with `origin` (where the scene's corner is) and `scale`. The preview time is in a ref; `PoseCache` as before.
- **Readout.** A small "47% Fit" pill at the bottom left (not in Figma): the level, and a Fit button that is on only when the view is not fit.
- **Pause markers.** Click selects, click again removes; Enter and Space on a focused marker do the same.

## 6. Panels
All panels are `#1C1917` with 20px corners and the Figma shadow, 320px wide at the right and 225px wide at the left.

**Right panel** (`RightPanel.tsx`), top to bottom, when a path is selected:
1. `PathCard`
2. `PauseCard` if a pause is selected, otherwise `FeelCard`
3. `MotionPanel`

No path selected: a short card "Pick a path to change how it moves."

**PathCard**: title, "Add Motion Object" label, a grey tray with object tiles (picture, or a drawn shape, or the text) and two dashed add tiles ("Image", "Shape", disabled), then "Spacing" and the slider. Object tiles show the Figma remove mark, disabled.

**FeelCard**: three options, each with a small curve drawing, a name and a line of text: Glide and Bounce side by side, Zip across the full width below (Figma 08 has a 2 x 2 grid for four; the third tile fills the second row). The picked one is indigo. `role="radiogroup"` with arrow keys.

**PauseCard** (Figma 137:2578): header with an indigo 22px pause badge, "Pause point" (Inter Bold 18) and a close circle ("x") at the top right (44px target with the small mark centred). Rows: 28px white thumb, name (Inter 600 13px), and a chip (pause bars and "1.5s") on a `#57534e` pill. The selected row has a 1.5px indigo outline. At 0 seconds the chip is hidden and the row text and thumb fade to 60%. The stepper is a `#404040` bar with a minus and a plus button (`#57534e`, 44px) and the number (Inter Bold 20) with "sec" (13px, muted) beside it. Nothing else: no quick picks, no stop or pass button, no position text, no footer link. The first object is selected when the card opens.

**MotionPanel**: icon and title, Smoothness and Speed sliders, then a lighter drawer below with Loop and Reverse switches (Figma shape).

**Slider look**: the Figma slider has no number. The shared `Slider` shows a value, so the panels pass a `hideValue` prop (added in task 1, off by default so the dev page is unchanged), and the value goes in `aria-valuetext`.

## 7. Left panel
`ToolsPanel`: title, three tool rows (icon + name), a divider, four shape buttons in `#EFE9E1` squares. Tool rows are `role="radio"` in a radiogroup (arrow keys, one tab stop).
`MotionStack`: title and rows. `MotionRow` is a `div` with two controls: the row button (select the path, label "Path 1, selected") and the eye button. Drag dots are decoration only (`aria-hidden`).
Row colours from Figma: selected white with a 2px indigo border, others `#857F7B`. Hidden: only the drawing goes to 15% opacity, plus the outline eye-closed icon; the row colour does not change. No other outline or border on a row or its buttons.
The eye is drawn 20 x 28 as in Figma with a 44 x 44 click area, `aria-pressed` true when hidden, name "Hide path" when visible and "Show path" when hidden. No pressed ring.

## 8. Bars
`TopBar`: a dark pill (`#1C1917`) with two cream round buttons (Undo, Redo), a divider, then an inner pill with Export (indigo, rocket icon) and the scene picker ("Scene 1" with a chevron). The last two are disabled with "Coming soon".
`BottomBar`: the crooked wood image with two web reels, "Create new scene" (cream, disabled) and the round indigo Play button (Pause icon while playing). The wood and reels come from Figma assets (task 9). The graveyard is a separate full-width SVG behind everything.
Decorative animation (bats, reel sway) uses CSS and stops under `prefers-reduced-motion`.

## 9. Figma vs steering `design.md`: conflicts and decisions (James, 2026-11-23)
| # | Topic | Figma | design.md | Decision |
|---|---|---|---|---|
| 1 | Pause marker colour | Indigo circle with pause bars, ringed when selected | Orange | **Indigo #6366F1.** Update steering `design.md` in task 6. |
| 2 | Pause label on the canvas | "Pause · 2 stop" | "Pause 1.5s" | **No label on the canvas.** The marker alone; details live in the Pause card. |
| 3 | Path line colour | Purple #6b3fd8 | Indigo #6366F1 | **Indigo #6366F1.** |
| 4 | Removing a pause point | "x" button at the top right of the Pause card header (added on frame 11) | Red Remove link, position text | **The "x" button.** Clicking the selected marker again also removes it. No position text, no Remove link. |
| 5 | Stop or pass | Rows with chips; no way to switch | Not stated | **One number per object.** 0 seconds passes (chip hidden, row faded). Default is the point's seconds. No toggle or button. |
| 6 | Feels | Four tiles in a compact row (88:2375): Glide, Bounce, Zip, Steady | Four feels (Glide, Bounce, Zip, Float) | **Four feels:** Glide, Bounce, Zip, Steady. Float removed (too like Glide); Steady added (constant speed). Both changed in the engine, types, tests, dev page and steering. |
| 7 | Pause card place | Replaces the Feel card (frame 11 has no Feel card) | "Between Path and Motion" | Same thing: between Path and Motion, in place of Feel. |
| 8 | Feel card | In frame 08 only | In the right panel list | Included. |
| 9 | Motion Stack row colours | Screens: white and grey; component set: light grey and blue tint | Not stated | **Screens.** Component set only for the eye icons and the 15% fade. |
| 10 | Face Direction | Yes/No in the Image card (03) | Not stated | Not in this spec. Value stays as is. |
| 11 | Danger red | Pink button, dark red text (03) | None decided | **From Figma.** Read in task 14 and 15, then added to steering `design.md`. |
| 12 | Top bar | Light and dark variants | Not stated | Dark, as in the screens. |
| 13 | Ghost trail | Faded copies behind objects | Not stated | **Not built.** |
| 14 | Hit target | Eye icon about 20px | 44px target | 44px target around the icon. |

## 10. Tests
Test files sit next to the code. Component tests use `jsdom` and `@testing-library/react` (added as local dev dependencies in task 1; each test file opts in with a `// @vitest-environment jsdom` comment, so the existing tests are unaffected).

Property tests (fast-check) and what they guard:
| Property | File |
|---|---|
| Any set of hidden paths: no guide drawn for them, object draw calls equal to the all-visible run, export render unchanged | `render/hiddenPaths.test.ts` |
| Eye twice = same set; eye on one path leaves the others alone; selecting, tool and eye never change the history | `store/editorStore.test.ts` |
| Any list of edits: undo all = first document, redo all = last; stack at most 50; no-change edits add no step; a drag adds exactly one step | `store/history.test.ts`, `editorStore.test.ts` |
| Spacing, speed, smoothness, seconds stay in range; slider to value round trip; engine receives the stored value | `store/documentEdits.test.ts`, `smoothMap.test.ts` |
| Pause card hold per object equals the engine's answer; 0 never holds; no override equals the default; total time = moving + holds | `store/pauseHolds.test.ts` |
| Fit scale keeps proportions and stays in the box; click maps back to scene position | `editor/canvas/useFitScale.test.ts` |

Component tests: top bar buttons enabled or disabled by history; tool choice; row click selects; eye button name, pressed state and 15% class; Path card slider updates the store; Feel choice; Pause card rows, chip hidden and row faded at 0, stepper limits (0 to 10), picks, close button, marker clicked twice removes; Motion panel switches; right panel shows Path, Feel, Motion (pause: Path, Pause, Motion); play and Space; narrow-window note; no banned words in the editor's text.

Selection test required by `tech.md` ("finishing a path selects it"): the store has `addFinishedPath(path)` already in the first task as a small action used later by drawing specs. It adds the path and selects it in the same call; one test covers it. (No drawing UI here.)

## 11. Risks
- Slider drags can flood history. Gestures (section 3) handle it and have a property test.
- Reel scenes are tall, so the canvas is small in the Figma layout. The box is capped, not stretched.
- The export render must not change. The existing determinism tests run in the render change task, and a new one checks the hidden set has no effect on `showPaths: false`.
- jsdom has no layout, so sizes cannot be tested there. The visual check task covers sizes in a real browser.
