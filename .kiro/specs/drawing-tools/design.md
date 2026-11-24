# Design: Drawing tools (Spec 3)

Implements `requirements.md`. Stack and folders follow `tech.md`. Figma values (sizes, colours, icons) are read from the nodes at the start of each UI task and copied exactly; this file only decides structure.

## 1. Where things live

```
src/engine/types.ts            + Anchor, PathSource, Path.source? (editor-only, the engine ignores it)
src/editor/draw/               pure geometry, no React, no DOM (like src/engine, but it knows about tools)
  bezier.ts                    flatten, split (de Casteljau), nearest point on a path, arc fraction
  smoothFreehand.ts            simplify + corner cutting for a freehand line
  fitCurve.ts                  fit cubic curves through points (Schneider), merge two segments
  anchorEdits.ts               scene edits: moveAnchor, moveHandle, setSmooth, addAnchor, removeAnchor, setClosed
  transformPath.ts             move and uniform resize of a whole path
  shapes.ts                    square, circle, star, spiral as anchors
  newPath.ts                   makes a Path (id, defaults) from anchors or points
src/store/                     + draft, subTool, editSelection in view state; toast list
src/editor/tools/              the tool registry and one controller per tool (pointer logic as pure state machines)
  registry.ts                  ToolDefinition { id, key, subTools[] }; the sub-tool bar reads it
  freehandTool.ts  penTool.ts  moveTool.ts
src/editor/canvas/DrawLayer.tsx   SVG overlay: dashed rubber band, anchors, handles, box, ghost point
src/editor/SubToolBar.tsx  HintBar.tsx  FloatingToolbar.tsx  ConvertBar.tsx  Toasts.tsx
```

Why `src/editor/draw` and not `src/engine`: `tech.md` says the engine never knows which tool drew a path. The geometry is the tools' business; the engine only gets points.

## 2. Data model

```ts
interface Anchor {
  p: Point                 // position, scene units
  in?: Point               // handle offset from p (absent = no handle)
  out?: Point
  smooth: boolean          // true: handles stay in line; false: corner
}
type PathSource =
  | { kind: 'curve'; anchors: Anchor[]; closed: boolean }   // Pen and shapes, and converted freehand
  | { kind: 'freehand' }                                    // points only, drawn by hand
interface Path { ...existing; source?: PathSource }
```

- `Path.points` stays the only thing the engine reads. For `kind: 'curve'`, `points = flatten(anchors, closed)` and is rewritten by every edit, in the same edit function, so the two can never disagree. A property test checks it.
- Old paths without `source` behave as before (no anchors, not freehand).
- Handles are stored as **offsets** from the anchor, so moving an anchor needs no handle maths and a move of the whole path is just `p += d`.
- Smooth means the two handle directions are opposite (collinear). Lengths are independent. Click-drag creates them equal.
- The draft is view state: `draft: { tool: 'freehand'; points: Point[] } | { tool: 'pen'; anchors: Anchor[]; pending?: Anchor } | null`. It is never in undo. Finishing builds one `Path` and calls `addFinishedPath` once (one undo step, selected in the same action), after the path is placed at index 0 so it draws on top (Spec 2 layer-order rule). `addFinishedPath` gets an `index` option for that.
- Path ids: `path-<n>`, unique in the scene, the generator is injected for tests.

## 3. Geometry

**Flatten.** Each cubic segment is split recursively until its control points are within `FLATNESS = 0.5` scene units of the chord. Output has no two equal neighbours, starts at the first anchor, and ends at the last anchor (or, if closed, ends back at the first). A segment with no handles is a straight line. Deterministic, so preview and export agree.

**Split.** De Casteljau at `t`: shape is unchanged. The new anchor is smooth when the segment had handles, a corner (no handles) when it was a line.

**Nearest point on a path.** Walk the flattened polyline, project the pointer onto each piece, keep the closest, then map back to (segment, t) by the piece's share of that segment's polyline. Returns the distance in scene units, so the tool can compare it with a hit radius in screen pixels divided by the zoom. Also returns the arc-length fraction `at` (0 to 1), used for pause points (`pauses` are already stored as fractions).

**Freehand smoothing** (`smoothFreehand`): Ramer-Douglas-Peucker with a tolerance of 1 screen pixel (in scene units), then two rounds of corner cutting (Chaikin) that keep the first and last point. Moving a point at most `tolerance + a small bound` from the raw line. Shift mode skips all of it: the path is exactly `[start, end]`.

**Curve fitting** (`fitCurve`): Schneider's algorithm (Graphics Gems, "An algorithm for automatically fitting digitized curves"): chord-length parametrise, fit one cubic with end tangents, reparametrise by Newton steps, split at the worst point if the error is above the tolerance, join neighbours as smooth points. Tolerance `max(2, 0.002 × shorter side)`. Corners in the input (angle above 50°) become corner points. A straight line gives 2 anchors. Output anchors keep the first and last input point exactly. Also exports `mergeSegments(a, b)`: re-fits one cubic through the flattened points of two neighbouring segments with the outer tangents, used by Remove point.

**Remove point.** Open path: dropping an end anchor just drops it. Any other anchor: `mergeSegments` of its two segments. Straight segments stay straight. Result: the curve stays close to its old shape, and add then remove gives back the original (exactly for straight segments, within the fit tolerance for curves). This is why the requirement says "re-fitted".

**Whole-path move and resize** (`transformPath`): `p' = origin + (p - origin) × s + d`, applied to points, anchors and handle offsets (handles scale, they do not translate). Uniform scale `s`, so arc-length fractions, and therefore pause points, are unchanged. A pure function on the path; the tool wraps a drag in one gesture (`beginGesture`, many `edit`, `endGesture`).

**Shapes** (`shapes.ts`), all given a centre and a size, returned as anchors, start point as in Requirement 5.3:

| Shape | Anchors | Closed | Start |
|---|---|---|---|
| Square | 4 corners | yes | top-left, clockwise |
| Circle | 4 smooth points, handles 0.5523 × radius | yes | top, clockwise |
| Star | 10 corners (5 outer, 5 inner at 0.4 × radius) | yes | top point, clockwise |
| Spiral | Archimedean, 2.5 turns, sampled every 15° and fitted with `fitCurve` | no | outer end, inward |

## 4. Tools as small state machines

Each tool is a pure reducer `(state, event) => { state, effects }`; the React layer only turns pointer events into events (position through `screenToScene`) and applies effects (store calls, toasts). That keeps the logic testable without a browser.

- **Inside-scene rule.** One helper `insideScene(p, scene)` decides everything in Requirement 1; Freehand and Pen both call it.
- **Freehand:** `down` (inside scene, else toast) → `draft.points = [p]`; `move` → append if the distance from the last point is at least 2 screen px (clamped into the scene; with Shift: `[start, p]`); `up` → finish if the length is at least 4 screen px; smoothing is applied once, at the end (the draft shows the raw line while dragging). The first-use hint toast is raised on the first `down` and remembered in `localStorage` (`dm.hint.shift`); if storage is not available it shows once per page load.
- **Pen:** `down` on the first anchor (3 or more anchors) → close and finish; `down` elsewhere inside the scene → add a pending corner anchor; `move` with the button down → pull the pending anchor's `out` handle (and mirror `in`, making it smooth); `up` → commit the anchor; `Enter`/`Escape` finish; `Backspace` pops. A `down` on a line of the selected curve path with no draft starts editing instead of a new path (hit radius 8 screen px).
- **Pen edit:** `down` on a handle or anchor → gesture; `move` → `moveHandle`/`moveAnchor`; `up` → end gesture. Alt-down on an anchor toggles smooth. Selected anchor lives in view state (`editSelection`).
- **Move:** the box is the bounds of the path's points. `down` inside the box → move gesture; `down` on the corner handle → resize gesture; `down` on a line elsewhere → select that path; `down` on empty scene → nothing changes except the pause selection. Resize keeps the top-left corner fixed and the aspect ratio: `s = max(dx / w, dy / h)` clamped so the shorter side stays at least 24.
- **Shapes:** the buttons are not a tool. A click makes the path, selects it, sets the tool to Move.

## 5. Rendering

- The draft is drawn by `renderScene` as a temporary path (id `DRAFT_ID`) appended at the top of the scene given to `paintPreview`, with `focusPathId = DRAFT_ID`. That uses the 20% fade built in Spec 2 and gives the draft the same start ring and end dot as a final path. The temporary scene is never put in the store.
- The SVG overlay (`DrawLayer`) draws only the editing marks that the canvas cannot: the dashed rubber band, anchors (squares), handles (circles), the selected-anchor fill, the ghost "+" point, and the Move box and corner handle. It uses the same `view` as the pause markers (`PauseMarkers.tsx`), so marks stay lined up at every zoom. Marks keep their screen size (they are divided by the zoom).
- The overlay has `pointer-events: none` except on the marks, and a transparent catcher over the scene for the active tool. Wheel, pinch, Space-pan and middle-button pan of Spec 2 are not touched.
- Export never draws overlay content. The export code already draws with `showPaths: false` and only the scene, so nothing changes there; a test makes sure of it.

## 6. Store additions (view state only)

`draft`, `subTool: SubToolId | null`, `editSelection: { pathId, anchorIndex } | null`, `editing: boolean` (edit mode on), `toasts: Toast[]`. `setTool` clears `draft` (finishing it first when it has 2 or more points), `subTool` and `editing`. `selectPath` clears `editSelection`. Undo or redo repairs `editSelection` (like `repairSelection` does for pauses). None of these go into undo snapshots, matching `tech.md`.

## 7. Tool registry and sub-tool bar

```ts
interface SubToolDefinition { id: string; label: string; icon: string; tooltip: string; key?: string; needs: 'path' | 'curve' }
interface ToolDefinition { id: ToolId; key: string; subTools: readonly SubToolDefinition[] }
```

`SubToolBar` shows `registry[activeTool].subTools`, or nothing when the list is empty. It sits where Figma 137:2556 puts it (above the wooden bar, centred). Only Pen registers sub-tools in this spec. `needs` decides the disabled state (Requirement 8.7).

## 8. The floating toolbar and the sub-tool bar

Figma 07 (older) has Corner, Smooth, Add point, Delete point, Close path, Done. Figma 11 (newer) has Add point, Remove point, Pause point in a sub-tool bar. Recommendation: keep the floating toolbar, but only for what the sub-tool bar does not cover: **Corner, Smooth, Close path, Done**. These act on the selected point or the whole path and have no other home. Add and Remove point are only in the sub-tool bar. This is a difference from Figma 07 and goes in `VISUAL_CHECK.md`. If James prefers to drop the floating toolbar, Corner and Smooth stay on Alt-click, Close path moves to clicking the first point, and Done is Escape; all of those already work, so removing it is a one-file change.

## 9. Errors and edge cases

- Pointer leaves the window during a drag: pointer capture keeps the drag; `pointercancel` ends it like `up` for Move and Pen edit, and cancels the draft for Freehand.
- Browser storage missing or full: the Shift hint shows once per page load.
- Zero-length segments, duplicate points and `NaN` from a bad event are dropped before they reach the geometry.
- A draft longer than 5000 points stops adding points (the line still finishes cleanly).
- A converted path with pause points keeps their fractions; fractions are not recomputed because the shape stays within the fit tolerance.

## 10. Testing

Unit tests for every function in `src/editor/draw`. Property tests (fast-check):

| Property | Where |
|---|---|
| Fitted curve stays within the tolerance of every freehand point; start and end are exact; anchors never exceed input points | `fitCurve` |
| Smoothed freehand keeps start and end, and stays within a bound of the raw line | `smoothFreehand` |
| Flatten starts and ends at the anchors; every flat point lies within the flatness of the true curve; closed paths end where they start | `bezier` |
| Add point does not change the flattened shape (within 2 × flatness) | `anchorEdits` |
| Add then remove the same point gives the same anchors and the same shape (within the fit tolerance; exact for lines) | `anchorEdits` |
| `points` always equals `flatten(source)` after any edit | `anchorEdits` |
| Move whole path then move back is the identity; resize by `s` then `1/s` is the identity (within 1e-6); pause fractions unchanged | `transformPath` |
| Any sequence of edits then undo all gives exactly the first document; redo all gives the last | store |
| A scene with `source` data renders and exports the same frames as without | render, export |
| Shapes: closed shapes are closed, fit inside the scene, start at the specified point | `shapes` |

Component tests: finishing a path (Freehand release, Pen close, Enter, Escape, shape click, convert) selects it in the same action; one undo step per action; toasts; keyboard; sub-tool bar shows only for Pen; disabled states; focus rings; 44px targets.

Each UI task ends with the side-by-side screenshot check at 1440 × 1024 and about 1430 × 757 (steering), and differences go in `docs/VISUAL_CHECK.md`.

## 11. Decisions made here (also in `docs/DECISIONS.md` when built)

| Question | Choice | Why |
|---|---|---|
| Where is editable data kept | On the path as `source`, flat points still on the path | The engine rule: it only sees points. One field, same pattern as `showLine` |
| Remove point | Re-fit the two segments into one | Add then remove returns to the same shape |
| Floating toolbar | Keep, with Corner, Smooth, Close, Done only | Removes the overlap with the sub-tool bar; nothing else does these |
| P key | P chooses Pen; while Pen is active, P toggles Pause point | James wants P = Pen; Figma's tooltip shows P for Pause point |
| Shape placement | Middle of the scene, 40% of the shorter side, tool back to Move | Prototype behaviour, no drag needed |
| Draft drawing | As a temporary path in the normal render | The fade and the look come for free; what you see is what is added |
| Move outside the scene | Allowed, the path's centre must stay inside | Keeps it reachable; the render already clips to the scene |
| New path objects | None (as before) | Adding objects is out of scope; to confirm with James |
