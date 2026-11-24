# Requirements: Drawing tools (Spec 3)

## Introduction
Spec 3 makes the Tools panel work: draw a path with Freehand, draw and edit a curve with the Pen, drop in a ready-made shape path, move and resize a path with Move, and turn a shaky freehand line into a smooth curve you can edit. It builds on the motion engine and export (spec `motion-engine-export`) and the editor screen (spec `editor-ui`). Rules come from `product.md`, `tech.md` and `design.md` (steering). **Figma is the source of truth**; where the steering or the old prototype differs, Figma and James's decisions win.

Figma file `S7xg55ZnXUHVwIZBs4BHq8`, page "Draw Motion — Light (haunted)". Frames read: 06 Pen tool, drawing a curve (85:598); 07 Pen tool, editing a path (85:2422); 10 Convert to editable path, before (88:2525); 10b Convert, after (88:4203); 11 Pen sub-tools, pause point (137:598, sub-tool bar 137:2556, tooltip 137:2574); Tools panel on 01 to 03 (18:600, 18:2127, 18:3679) and the Tools component set (25:1186). Screenshots are in `docs/figma/` (`06-pen-drawing-curve.png`, `07-pen-editing-path.png`, `10-convert-before.png`, `10b-convert-after.png`, `11-pen-subtools-pause.png`). Exact sizes and colours are read from each node at the start of each UI task.

How the tools should *feel* also comes from James's earlier prototype (https://image-pull-96363411.figma.site/): drawing only inside the scene, Shift for straight lines, one click for shapes, a bounding box to move and resize. The prototype is a guide for feel only.

Terms: a **path** is a drawn line that objects ride on. An **anchor** is a point you can drag on a path; a **handle** is the little dot that bends the curve at an anchor. A **corner point** turns sharply; a **smooth point** flows through. The **draft** is the path being drawn and not finished yet. The **document** is the data that undo and redo restore; **view state** (selection, tool, draft) is not in undo.

## Planned for Spec 4 (wanted, not drawing tools)
- **Text objects** and **Direction** (forward or backward), from the prototype. James wants them and will design them in Figma first. Spec 3 does not build them and leaves room for them (a path has no object limits that would block them).

## Out of scope
- **Tool shortcut keys** (V, F, P and any other key that chooses a tool or a sub-tool). James: none for now. Keys that act inside a drawing (Enter, Escape, Delete, Backspace, arrow keys) stay, because Figma's hint bars show them.
- **Trail** (ghost copies with a count). Dropped by James to keep the app simple; not planned.
- Adding, removing or changing motion objects (Image, Shape and text tiles stay as they are). A newly drawn path starts plain, with no object (James, 2026-11-24); people add objects from the Path card in a later spec.
- Rotating a path, drawing several paths at once, copy and paste, group move.
- The Image card, Scene card, start screen, templates, scenes list, export window, autosave, mobile layout.
- Touch and pen-tablet pressure. Mouse and trackpad only (pointer events will work for touch, but it is not designed or tested).

## Requirements

### Requirement 1: Drawing only happens inside the scene
**User story:** As a user, I want to draw inside the scene only, so that a path never starts somewhere I cannot see it.

Acceptance criteria
1. WHEN a Freehand drag or a first Pen click starts outside the scene rectangle, THE SYSTEM SHALL not start a path and SHALL show a red toast: "You can only draw inside a scene".
2. THE toast SHALL go away by itself after about 3 seconds, can be closed with an x, and SHALL not stack: a second one replaces the first.
3. WHILE a draft is going on and the pointer leaves the scene, THE SYSTEM SHALL keep the draft and stop adding points outside the scene (Freehand points are clamped to the scene edge; a Pen click outside the scene is ignored with the same toast).
4. THE SYSTEM SHALL read every pointer position with `screenToScene` (`view.ts`), so drawing is right at any zoom and pan.
5. THE toast SHALL be announced to screen readers (`role="status"`), use plain words and sit at the top centre below the top bar.

### Requirement 2: Freehand
**User story:** As a user, I want to drag to draw a line, so that I can sketch how something moves.

Acceptance criteria
1. WHEN Freehand is the active tool and the user drags inside the scene, THE SYSTEM SHALL draw the line as they move, in the path colour, with the other path lines faded to 20% (Requirement 7).
2. WHEN the user releases, THE SYSTEM SHALL smooth the line (drop wobble, keep the start and end exactly) and add it as a new path at the top of the Motion Stack.
3. THE new path SHALL be selected in the same action, so the Path, Feel and Motion panels show at once. A test SHALL cover it (steering `tech.md`).
4. IF the drag is shorter than 4 screen pixels in total, THEN THE SYSTEM SHALL add nothing.
5. WHILE the Shift key is held, THE SYSTEM SHALL draw a straight line from the start of the drag to the pointer instead. Pressing or releasing Shift during a drag switches between the two at once. The result is a path of two points.
6. THE FIRST time the user draws with Freehand in this browser, THE SYSTEM SHALL show a hint toast "Hold 'SHIFT' to draw straight lines" with a close x. It SHALL not show again once shown (remembered in the browser's own storage; nothing is sent anywhere).
7. THE path SHALL keep the points as drawn after smoothing, and remember that it was drawn freehand (so "Convert to editable path" can be offered, Requirement 9).
8. THE whole drag, release included, SHALL be one undo step.

### Requirement 3: Pen, drawing a curve
**User story:** As a user, I want to click points and drag to bend, so that I get a smooth curve with few points.

Acceptance criteria
1. WHEN Pen is active and the user clicks inside the scene, THE SYSTEM SHALL add a **corner point** there. A click and drag adds a **smooth point**: the drag pulls out its handle, and the opposite handle mirrors it. While dragging, a small tooltip "Drag to bend the curve" shows (Figma 06).
2. WHILE drawing, THE SYSTEM SHALL show a dashed line from the last point to the pointer, the points as small squares in indigo, and the hint bar of Figma 06: "Pen · Click to add a point · Drag to bend · Click the first point to close · Enter to finish".
3. WHEN the user clicks the first point (with at least 3 points), THE SYSTEM SHALL close the path and finish it.
4. WHEN the user presses Enter or Escape with at least 2 points, THE SYSTEM SHALL finish the path as an open path. With fewer than 2 points they cancel the draft and add nothing.
5. THE finished path SHALL be added at the top of the Motion Stack and selected in the same action, then stay in edit mode (Requirement 4). A test SHALL cover it.
6. WHILE drawing, Backspace or Delete SHALL remove the last point.
7. WHEN the user switches tool while a draft has 2 or more points, THE SYSTEM SHALL finish it (not lose it). With fewer, it SHALL be dropped.
8. THE finished path SHALL be flattened to a list of points for the engine (steering `tech.md`: the engine never knows which tool drew it), and keep its anchors and handles so it can be edited.
9. THE whole drawing, from the first click to finishing, SHALL be one undo step.

### Requirement 4: Pen, editing a path
**User story:** As a user, I want to move points and bend the curve after drawing, so that I can get it right.

Acceptance criteria
1. WHILE Pen is active and a path with anchors is selected, THE SYSTEM SHALL show its anchors as squares (the selected one filled) and, for the selected anchor, its handles as small circles joined to it by a line (Figma 07).
2. WHEN the user clicks a path line (in the Motion Stack's selected path or on the canvas) with the Pen, THE SYSTEM SHALL select that path and show its anchors. Clicking empty scene starts a new path.
3. WHEN the user drags an anchor, THE SYSTEM SHALL move it together with its handles; WHEN the user drags a handle, THE SYSTEM SHALL bend the curve. On a smooth point the opposite handle turns to stay in line and keeps its own length; on a corner point each handle moves alone.
4. WHEN the user Alt-clicks an anchor (or, once the floating toolbar is built, presses Corner or Smooth in it), THE SYSTEM SHALL switch it between corner and smooth. Making a point smooth gives it handles in line with its neighbours; making it a corner removes its handles' link (the handles stay where they are).
5. WHEN the user presses Delete or Backspace with an anchor selected, THE SYSTEM SHALL remove it (same as the Remove point sub-tool). A path never goes below 2 points (open) or 3 points (closed).
6. **ON HOLD until James confirms** (Task 17). THE floating toolbar of Figma 07 SHALL show Corner, Smooth, Close path (Open path when closed) and Done. See Requirement 10 for what happened to Add point and Delete point.
7. WHEN the user presses Done or Escape, THE SYSTEM SHALL leave edit mode and keep the path selected. The hint bar of Figma 07 shows: "Drag points and handles · Alt-click a point to switch corner/smooth · Delete removes a point · Esc when done".
8. **ON HOLD with the floating toolbar.** WHEN the path is open, "Close path" SHALL join the last point to the first with a straight or curved segment; WHEN closed, "Open path" SHALL take that segment away again. Each is one undo step.
9. A drag (anchor or handle) SHALL be one undo step. Every other edit here SHALL be one undo step.
10. WHILE a path is edited, THE SYSTEM SHALL keep each pause point at the same fraction of the path (`at` does not change), and objects keep moving along the new shape.

### Requirement 5: Shape paths
**User story:** As a user, I want to click a shape and get a path of that shape, so that I do not have to draw a circle by hand.

Acceptance criteria
1. WHEN the user clicks Square, Circle, Star or Spiral in the Tools panel, THE SYSTEM SHALL add one path of that shape in the middle of the scene at a set size (40% of the shorter side of the scene), selected in the same action, and set the active tool back to Move. No drag is needed.
2. THE shape paths SHALL be editable like Pen paths (square: 4 corner points, closed; circle: 4 smooth points, closed; star: 5-point star, 10 corner points, closed; spiral: smooth points, open).
3. THE objects SHALL follow each shape from its start: square from the top-left corner going clockwise, circle from the top going clockwise, star from the top point going clockwise, spiral from its **open outer end** going inward.
4. THE four buttons SHALL lose their "coming soon" look: each has a name ("Square" and so on), a visible focus ring and a 44px target.
5. Adding a shape SHALL be one undo step, and the new path SHALL be at the top of the Motion Stack.
6. IF the scene is smaller than 200 in either side, THEN the shape SHALL still fit inside the scene.

### Requirement 6: Move tool, box, move and resize
**User story:** As a user, I want to move and resize a whole path, so that I can place it without redrawing.

Acceptance criteria
1. WHILE Move is active and a path is selected, THE SYSTEM SHALL show a thin dashed bounding box around it (indigo, as Figma frame 10), with one square resize handle at its bottom-right corner. The box is never part of an export.
2. WHEN the user drags inside the box, THE SYSTEM SHALL move the whole path (points, anchors and handles together). The path's centre stays inside the scene.
3. WHEN the user drags the corner handle, THE SYSTEM SHALL resize the path around its top-left corner and keep its proportions. The size never goes below 24 scene units on its shorter side.
4. WHEN the user clicks a path line or its Motion Stack row, THE SYSTEM SHALL select that path; clicking empty scene clears the selection of a pause point but keeps the path.
5. Moving and resizing keep each pause point at the same fraction of the path, and object sizes do not change.
6. EACH drag SHALL be one undo step.
7. THE box and handle SHALL have a visible focus ring when reached by keyboard; arrow keys move the selected path by 1 unit (10 with Shift), each key press one undo step that merges while keys repeat.

### Requirement 7: Drawing fade
**User story:** As a user, I want other lines to step back while I draw, so that I can see what I am drawing.

Acceptance criteria
1. WHILE a draft exists (Freehand drag or Pen drawing in progress), THE SYSTEM SHALL draw every other path's line and pause markers at 20% and the draft at 100%, using the render option `focusPathId` that Spec 2 built. Objects are never faded.
2. WHEN the draft finishes or is cancelled, THE SYSTEM SHALL clear the option at once.
3. THE draft SHALL be drawn by the same render function as finished paths (as a temporary path), so what is drawn is what is added.

### Requirement 8: Pen sub-tool bar
**User story:** As a user, I want a small bar of Pen actions above the wooden bar, so that I can add points, remove points and pause objects.

Acceptance criteria
1. WHILE Pen is the active tool, THE SYSTEM SHALL show the sub-tool bar of Figma frame 11 (137:2556) above the wooden bottom bar with Add point, Remove point and Pause point, each with its pen-nib icon exported from Figma and a text label. No other tool shows a bar (steering `tech.md`).
2. THE bar SHALL be built so that a tool registers its own sub-tools in one list (name, label, icon, key), and the bar shows the active tool's list.
3. THE active sub-tool SHALL be orange #F97316 with a tooltip above it (Figma 137:2574): "Click a point on the path to pause there" for Pause point (no key badge: James hid it in Figma 137:2574); "Click to add a point" for Add point; "Click a point to remove it" for Remove point. Clicking the active sub-tool again turns it off.
4. **Add point:** WHEN the user clicks on the selected path's line, THE SYSTEM SHALL add a point there without changing the shape. A hover ghost point (Figma 07, 18px "+") follows the line.
5. **Remove point:** WHEN the user clicks an anchor of the selected path, THE SYSTEM SHALL remove it. The curve is re-fitted so it stays close to its old shape. Not possible below the minimum number of points (Requirement 4.5).
6. **Pause point:** WHEN the user clicks on the selected path, THE SYSTEM SHALL add a pause point there (1 second for every object), select it, and the existing Pause point card appears. Clicking a selected marker again removes it (as built in Spec 2). Pause markers are the indigo ones of Spec 2, with no text label on the canvas. The hint bar of Figma 11 shows: "Pause point · Click a point to make objects stop there · Click again to remove · Esc when done".
7. THE sub-tool buttons SHALL be disabled (with `aria-disabled` and a tooltip) when no path is selected, or, for Add and Remove point, when the selected path has no anchors (a freehand path: "Convert it to an editable path first").
8. Each use SHALL be one undo step. The active sub-tool is view state (not in undo) and resets when the tool changes.

### Requirement 9: Convert to editable path
**User story:** As a user, I want to turn my shaky line into a smooth curve I can edit, so that I do not have to redraw it.

Acceptance criteria
1. WHEN the selected path was drawn freehand, THE SYSTEM SHALL show the bar of Figma 10 above the scene: "Freehand path · N points" with a "Convert to editable path" button and the hint "Turns a shaky freehand line into a smooth curve you can edit with the Pen tool". The dashed box is the Move tool's box (Requirement 6).
2. WHEN the user converts, THE SYSTEM SHALL replace the points with a smooth curve fitted through them (few anchors, as Figma 10b: 121 points → 5 editable points), keep the start and end exactly, and show the bar of Figma 10b: "Converted: N points → M editable points", an Undo button and an "Edit with Pen" button.
3. THE conversion SHALL be one undo step. The Undo button in the bar does exactly what the top bar's Undo does.
4. "Edit with Pen" SHALL switch to Pen with the path selected, showing its anchors.
5. THE fitted curve SHALL stay within a small distance of every freehand point (2 scene units per 1000 units of the scene's shorter side, at least 2), and SHALL never have more anchors than the freehand path has points.
6. THE converted path SHALL keep its id, pause points (same fractions), objects and motion settings.
7. AFTER converting, the bar SHALL not offer "Convert" again for that path (it is no longer a freehand path).

### Requirement 10: Floating toolbar and the sub-tool bar
**User story:** As a user, I do not want two places to add and remove points.

Acceptance criteria
1. THE sub-tool bar is the one place for Add point and Remove point (Requirement 8). **James is still deciding whether the floating toolbar is built at all; Task 17 waits for his answer.** IF it is built, THE floating toolbar of Figma 07 SHALL therefore show only Corner, Smooth, Close path (Open path) and Done. Its "Add point" and "Delete point" buttons are left out.
2. THE difference from Figma 07 SHALL be listed in `docs/VISUAL_CHECK.md` and `docs/DECISIONS.md`. James decides at the end of the spec whether the floating toolbar stays at all.
3. THE label "Remove point" SHALL be the only name used for removing (steering `design.md`); the word "Delete" appears only as a key name.

### Requirement 11: Keyboard, undo and access
**User story:** As a keyboard user, I want the drawing keys and visible focus, so that I can work without hunting.

Acceptance criteria
1. THERE SHALL be no key that chooses a tool or a sub-tool in this spec (James, 2026-11-24). Keys that act inside a drawing are ignored while the user types in a field.
2. Enter finishes a Pen draft; Escape finishes a Pen draft, ends edit mode, ends a sub-tool, or closes a toast, whichever applies first; Delete and Backspace remove the selected anchor.
3. Every action in this spec SHALL be one undo step, and undo and redo SHALL restore the document exactly (same data). Selection, tool, sub-tool, draft and toasts are not part of undo.
4. EVERY new control SHALL have a visible focus ring (shown only for keyboard focus), an accessible name and a 44px minimum target.
5. THE canvas SHALL not be the only way to do things: a path's anchors can be reached and moved with keyboard (Tab to an anchor, arrow keys move it by 1 unit, 10 with Shift).
6. Text SHALL use the plain-words list: no "Bézier", "keyframe", "anchor" or "handle" on screen. "Point", "bend" and "curve" are used instead.

### Requirement 12: The new paths in the rest of the app
**User story:** As a user, I want a drawn path to behave like any other path.

Acceptance criteria
1. EVERY path, freehand or shape, SHALL get its own row at the top of the Motion Stack with a small drawing of its shape (`PathPreviewIcon`), selected when new.
2. THE engine, render and export SHALL see only the flattened points; a scene with editing data and the same scene without it SHALL render and export the same frames.
3. THE path's editing data (anchors, handles, closed or not, drawn freehand) SHALL live on the path as editor-only data that the engine and the export ignore (like `showLine`).
4. WHEN a path is hidden (eye), its anchors, handles and box are not shown; WHEN its line is hidden ("Show line" off), the editing marks still show while it is being edited.
5. NO user picture or data SHALL leave the browser.
