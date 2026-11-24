# Design: Drawing tools (Spec 3)

Implements `requirements.md`. Stack and folders follow `tech.md`. Figma values (sizes, colours, icons) are read from the nodes at the start of each UI task and copied exactly; this file only decides structure.

## 1. Where things live

```
src/engine/types.ts            Anchor, PathSource, Path.source? (editor-only, the engine ignores it)
src/editor/draw/               pure geometry, no React, no DOM (built in tasks 1 to 5)
  bezier.ts                    flatten, split (de Casteljau), nearest point on a line and on a curve
  smoothFreehand.ts            simplify, corner cutting, Shift line
  fitCurve.ts                  fit curves through points (Schneider), mergeSegments (exact after a split)
  anchorEdits.ts               scene edits: moveAnchor, moveHandle, setSmooth, addAnchorAt, addAnchorNear, removeAnchor
  transformPath.ts             move and uniform resize of a whole path
  shapes.ts                    square, circle, star, spiral as points
  newPath.ts                   makes a Path (id, defaults) from points with handles
  hitTest.ts                   which path, point, handle or box part is under the pointer
src/store/                     draft, subTool, selectedPoint, toast in the view state; addFinishedPath
src/editor/tools/              pointer logic as small pure state machines
  subTools.ts                  the sub-tool list the bar reads (Add point, Remove point, Pause point)
  freehandTool.ts  moveTool.ts
src/editor/canvas/DrawLayer.tsx   SVG overlay: points, handles, ghost point, box and corner handle
src/editor/SubToolBar.tsx  Toasts.tsx   (no hint bar: James removed it, 2026-11-24)
```

Why `src/editor/draw` and not `src/engine`: `tech.md` says the engine never knows which tool drew a path. The geometry is the editor's business; the engine only gets points.

## 2. Data model

```ts
interface Anchor { p: Point; in?: Point; out?: Point; smooth: boolean }   // handles are offsets from p
type PathSource = { kind: 'curve'; anchors: Anchor[]; closed: boolean }
interface Path { ...existing; source?: PathSource }
```

- `Path.points` stays the only thing the engine reads. Every edit rewrites `points = flatten(anchors, closed)` in the same edit function (`withCurve`), so the two can never disagree. A property test checks it.
- Every new path (freehand or shape) has a `source`. Old paths without one (the sample scene) can still be moved, resized and selected, but show no points; the sub-tool bar's Add and Remove point are disabled for them, and Pause point works.
- Handles are offsets, so moving a point or the whole path needs no handle maths. Zero-length handles are dropped.
- The draft is view state: `draft: { points: Point[]; straight: boolean } | null`. Never in undo. Finishing builds one `Path` and calls `addFinishedPath` once: added at index 0 (draws on top, Spec 2 layer-order rule), selected, tool set to Move, one undo step.
- Path ids: `path-<n>`, the first free number in the scene.

## 3. Freehand to curve

On release: `dedupe` → if Shift: two corner points `[start, end]` → otherwise `fitCurve(points, tolerance)` with `tolerance = 1.5 / zoom` scene units (1.5 screen pixels at the zoom it was drawn at). `fitCurve` already keeps the ends exact, turns sharp turns (above 50°) into corner points and never returns more points than it was given. A light `simplify` at the same tolerance runs first only when the line has more than 4000 points. The draft shows the raw line while dragging.

## 4. Tools as small state machines

Each tool is a pure reducer `(state, event) => { state, effects }`; the React layer turns pointer events into events (positions through `screenToScene`) and applies the effects (store calls, toasts). The logic is tested without a browser.

- **Inside-scene rule.** One helper `insideScene(p, scene)`.
- **Freehand:** `down` (inside, else the red toast) → `draft = { points: [p] }`; `move` → append when at least 2 screen px from the last point, clamped into the scene; Shift makes the draft `[start, p]`; `up` → finish when the line is at least 4 screen px long, else drop it; `cancel` drops it. The first-use Shift hint is raised on the first `down` and remembered in `localStorage` (`dm.hint.shift`); without storage it shows once per page load.
- **Move**, with a path selected, hit-tests in this order: handle of the selected point → point → corner handle of the box → another path's line (selects it) → inside the box (move) → empty scene (clears the point and pause selection). Alt on a point = toggle corner/smooth (a click, no drag); Alt on a handle = break the pair for that drag. With no path selected: a line selects its path; empty scene does nothing.
- **Sub-tool on:** the Move reducer hands every click on the selected path to the sub-tool (Add: `addAnchorNear`; Remove: `removeAnchor` on the point hit; Pause: add a pause at the nearest fraction). Dragging is off.
- Drags use the store's gesture (`beginGesture`, many `edit`, `endGesture`), so each drag is one undo step. Move and resize rebuild from the path as it was when the drag began (`movePathFrom`, `resizePathFrom`), so there is no build-up of rounding errors.
- **Shapes** are buttons, not a tool: a click makes the path (`shapeForScene`), adds it with `addFinishedPath` (selected, tool Move).

## 5. Rendering

- The draft is drawn by `renderScene` as a temporary path (id `DRAFT_ID`) put at the top of the scene given to `paintPreview`, with `focusPathId = DRAFT_ID`. The 20% fade of Spec 2 does the rest. The temporary scene is never put in the store.
- `DrawLayer` (SVG, same `view` as `PauseMarkers.tsx`) draws only the editing marks: points (squares), handles (circles and lines), the ghost "+", the dashed box and its corner handle. Marks keep their screen size at every zoom. It also hosts the transparent pointer catcher over the scene. Wheel, pinch and pan from Spec 2 are not touched.
- The export never draws overlay content: it already draws with `showPaths: false`. A test makes sure a scene with `source` data exports the same frames as without.

## 6. Store additions (view state only)

`draft`, `subTool: SubToolId | null`, `selectedPoint: { pathId, index } | null`, `toast` (one at a time). `addFinishedPath(path)` adds at the top, selects, sets the tool to Move, clears the sub-tool, one undo step. `setTool` and `selectPath` clear `subTool` and `selectedPoint`. Undo and redo repair `selectedPoint` (dropped when the point is gone). None of these go into undo snapshots (`tech.md`).

## 7. Sub-tool bar

```ts
interface SubToolDefinition { id: SubToolId; label: string; icon: string; tooltip: string; needsPoints: boolean }
```

`SubToolBar` shows the list whenever a path is selected and no draft exists. It sits where Figma 137:2556 puts it. `needsPoints` disables Add and Remove point (with a tooltip) for a path with no editable points.

## 8. Errors and edge cases

- Pointer leaves the window during a drag: pointer capture keeps the drag; `pointercancel` ends a Move drag like `up` and drops a Freehand draft.
- Browser storage missing or full: the Shift hint shows once per page load.
- Bad numbers from an event are dropped before they reach the geometry (the edits already return the same scene for them).
- A draft longer than 5000 points stops adding points.

## 9. Testing

Unit and property tests for every function in `src/editor/draw` (tasks 1 to 5, done). Further property tests:

| Property | Where |
|---|---|
| A freehand line becomes a curve that keeps every drawn point within the tolerance; ends exact; no more points than drawn | `newPath` / freehand finish |
| Hit-testing finds a point when the pointer is on it at any zoom | `hitTest` |
| Any sequence of tool, draft, sub-tool and toast actions leaves the undo stacks unchanged | store |
| Any sequence of edits, then undo all, gives exactly the first document; redo all gives the last | whole flow |
| A scene with `source` data renders and exports the same frames as without | render, export |

Component tests: a finished path (Freehand release, shape click) is selected in the same action and the tool is Move; one undo step per action; toasts; keys; the sub-tool bar shows only with a selected path; disabled states; focus rings; 44px targets. Each UI task ends with the side-by-side screenshot check at 1440 x 1024 and about 1430 x 757, and differences go in `docs/VISUAL_CHECK.md`.

## 10. Decisions

| Question | Choice | Why |
|---|---|---|
| Pen tool | None | James, 2026-11-24: simple for non-designers; Figma 25:1186 has no Pen |
| Convert step | None: a freehand line is fitted on release | Every path is editable from the start; frames 10 and 10b are parked |
| Where points are edited | Move tool, on the selected path | Figma 07 "Selected path — editing points" |
| Sub-tool bar | Shows when a path is selected | Figma 11 "Selected path — sub-tools" |
| Tool after drawing | Move (for Freehand and shapes) | Points can only be edited with Move, so the new path can be edited at once; to confirm with James |
| Where editable data is kept | On the path as `source`, flat points still on the path | The engine only sees points; same pattern as `showLine` |
| Remove point | Re-fit the two segments into one; exact when the point was just added | Add then remove returns to the same path |
| Tool keys | None | James, 2026-11-24 |
| New path objects | None, a plain path | James, 2026-11-24 |
| Floating toolbar | None | James, 2026-11-24; Alt-click, Alt-drag, Esc and Delete do its jobs |
| Fit tolerance | 1.5 screen pixels at the drawing zoom | Close to the hand-drawn line, few points |
