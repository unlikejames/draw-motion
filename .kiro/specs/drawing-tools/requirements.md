# Requirements: Drawing tools (Spec 3)

## Introduction
Spec 3 makes the Tools panel work, kept simple for people who are not designers: draw a path with Freehand or drop in a ready-made shape, and every path you make is at once an editable path. With the Move tool you select a path, move and resize it, drag its points and handles, and use the sub-tool bar to add points, remove points and add pause points. It builds on the motion engine and export (spec `motion-engine-export`) and the editor screen (spec `editor-ui`). Rules come from `product.md`, `tech.md` and `design.md` (steering). **Figma is the source of truth**; where the steering or the old prototype differs, Figma and James's decisions win.

Figma file `S7xg55ZnXUHVwIZBs4BHq8`, page "Draw Motion — Light (haunted)". Frames read: 07 "Selected path — editing points" (85:2422); 11 "Selected path — sub-tools, pause point" (137:598, sub-tool bar 137:2556, tooltip 137:2574); the Tools panel on 01 to 03 (18:600, 18:2127, 18:3679) and the Tools component set (25:1186: Move, Freehand and the four shapes, no Pen). Frames 06 (Pen drawing), 10 and 10b (Convert) are parked in Figma and not built. Screenshots are in `docs/figma/` (`07-selected-path-editing-points.png`, `11-selected-path-subtools-pause.png`). Exact sizes and colours are read from each node at the start of each UI task.

How the tools should *feel* also comes from James's earlier prototype (https://image-pull-96363411.figma.site/): drawing only inside the scene, Shift for straight lines, one click for shapes, a box to move and resize. The prototype is a guide for feel only.

Terms: a **path** is a drawn line that objects ride on. A **point** (in code: anchor) is a spot on a path you can drag; a **handle** is the little dot that bends the curve at a point. A **corner point** turns sharply; a **smooth point** flows through. The **draft** is the line being drawn and not finished yet. The **document** is the data that undo and redo restore; **view state** (selection, tool, sub-tool, draft, toasts) is not in undo.

## Planned for Spec 4 (wanted, not drawing tools)
- **Text objects** and **Direction** (forward or backward), from the prototype. Figma 07 and 11 already show a Text tile and a Direction control; Spec 3 does not build them.

## Out of scope
- **Pen tool.** Removed from the design (James, 2026-11-24). There is no click-by-click drawing; Freehand and shapes are the only ways to make a path.
- **Convert to editable path** as a separate step (frames 10 and 10b, parked). Every path is editable from the start.
- **Trail** (ghost copies with a count). Dropped by James to keep the app simple; not planned.
- **Tool shortcut keys** (any key that chooses a tool or a sub-tool). Keys that act on a selection (Escape, Delete, Backspace, arrow keys) stay (they act on the selected point, sub-tool or toast).
- Closing or opening a path after it is made. Freehand paths are open; shapes are as they are made.
- Adding, removing or changing motion objects. A new path starts plain, with no object (James, 2026-11-24); people add objects from the Path card in a later spec.
- Rotating a path, several paths at once, copy and paste.
- The Image card, Scene card, start screen, templates, scenes list, export window, autosave, mobile layout.
- Touch and pen-tablet pressure. Mouse and trackpad only.

## Requirements

### Requirement 1: Drawing only happens inside the scene
**User story:** As a user, I want to draw inside the scene only, so that a path never starts somewhere I cannot see it.

Acceptance criteria
1. WHEN a Freehand drag starts outside the scene rectangle, THE SYSTEM SHALL not start a path and SHALL show a red toast: "You can only draw inside a scene".
2. THE toast SHALL go away by itself after about 3 seconds, can be closed with an x, and SHALL not stack: a second one replaces the first.
3. WHILE a draft is going on and the pointer leaves the scene, THE SYSTEM SHALL keep the draft and clamp new points to the scene edge.
4. THE SYSTEM SHALL read every pointer position with `screenToScene` (`view.ts`), so drawing and editing are right at any zoom and pan.
5. THE toast SHALL be announced to screen readers (`role="status"`), use plain words and sit at the top centre below the top bar.

### Requirement 2: Freehand
**User story:** As a user, I want to drag to draw a line, so that I can sketch how something moves.

Acceptance criteria
1. WHEN Freehand is the active tool and the user drags inside the scene, THE SYSTEM SHALL draw the line as they move, in the path colour, with the other path lines faded to 20% (Requirement 7).
2. WHEN the user releases, THE SYSTEM SHALL fit the line at once into a few clean points with handles (a smooth curve that stays close to what was drawn, start and end exact; sharp turns become corner points) and add it as a new path at the top of the Motion Stack. There is no separate convert step.
3. THE new path SHALL be selected in the same action, so the Path, Feel and Motion panels, its points and the sub-tool bar show at once. The active tool SHALL switch to Move in the same action, so the user can edit straight away. A test SHALL cover it (steering `tech.md`).
4. IF the drag is shorter than 4 screen pixels in total, THEN THE SYSTEM SHALL add nothing.
5. WHILE the Shift key is held, THE SYSTEM SHALL draw a straight line from the start of the drag to the pointer instead. Pressing or releasing Shift during a drag switches at once. The result is a path of two corner points.
6. THE FIRST time the user draws with Freehand in this browser, THE SYSTEM SHALL show a hint toast "Hold 'SHIFT' to draw straight lines" with a close x. It SHALL not show again once shown (remembered in the browser's own storage; nothing is sent anywhere).
7. THE fitted curve SHALL keep every drawn point within a small distance (1.5 screen pixels at the zoom it was drawn at, in scene units, plus the flattening error) and SHALL never have more points than were drawn.
8. THE whole drag, release included, SHALL be one undo step.

### Requirement 3: Shape paths
**User story:** As a user, I want to click a shape and get a path of that shape, so that I do not have to draw a circle by hand.

Acceptance criteria
1. WHEN the user clicks Square, Circle, Star or Spiral in the Tools panel, THE SYSTEM SHALL add one path of that shape in the middle of the scene at a set size (40% of the shorter side of the scene), selected in the same action, and set the active tool to Move. No drag is needed.
2. THE shape paths SHALL be editable like any path (square: 4 corner points, closed; circle: 4 smooth points, closed; star: 10 corner points, closed; spiral: smooth points, open).
3. THE objects SHALL follow each shape from its start: square from the top-left corner going clockwise, circle from the top going clockwise, star from the top point going clockwise, spiral from its **open outer end** going inward.
4. THE four buttons SHALL lose their "coming soon" look: each has a name ("Square" and so on), a visible focus ring and a 44px target.
5. Adding a shape SHALL be one undo step, and the new path SHALL be at the top of the Motion Stack.
6. THE shape SHALL fit inside the scene for any scene size.

### Requirement 4: Selecting a path
**User story:** As a user, I want to click a path to work on it.

Acceptance criteria
1. WHILE Move is active, WHEN the user clicks a path line on the canvas (within 8 screen pixels), THE SYSTEM SHALL select that path; the top-most path wins when lines cross. Clicking its Motion Stack row also selects it (as built in Spec 2).
2. WHEN the user clicks an empty part of the scene (not on a line, point, handle, the box or an object) or the empty workspace around it, THE SYSTEM SHALL unselect the path (James, 2026-11-24): no Motion Stack row outline, no box, points or handles, no sub-tool bar. A click on a moving object selects that object's path instead. Clicks in the panels, the top bar and the bottom bar never unselect. Unselecting is not an undo step.
3. A hidden path (eye) cannot be clicked on the canvas.
4. WHEN the user presses Escape and nothing is being dragged (and there is no line being drawn, selected point, sub-tool or toast to clear first), THE SYSTEM SHALL unselect the path.

### Requirement 5: Editing points (Figma 07)
**User story:** As a user, I want to drag the points of a path and bend it, so that I can get the motion right without redrawing.

Acceptance criteria
1. WHILE Move is active and a path is selected, THE SYSTEM SHALL show its points as small squares (the selected point filled) and, for the selected point, its handles as small circles joined to it by a line (Figma 07). This works the same for freehand paths and shapes.
2. WHEN the user drags a point, THE SYSTEM SHALL move it together with its handles. WHEN the user drags a handle, THE SYSTEM SHALL bend the curve; on a smooth point the other handle turns to stay in line and keeps its own length.
3. WHEN the user holds Alt and drags a handle, THE SYSTEM SHALL move that handle alone and make the point a corner point (the pair is broken).
4. WHEN the user Alt-clicks a point, THE SYSTEM SHALL switch it between corner and smooth. Smooth gives it handles in line with its neighbours; corner keeps the handles where they are, no longer linked.
5. WHEN the user presses Delete or Backspace with a point selected, THE SYSTEM SHALL remove it (same as Remove point). A path never goes below 2 points (open) or 3 points (closed).
6. WHEN the user presses Escape, THE SYSTEM SHALL clear the point selection (then the sub-tool, then a toast, whichever applies first) and keep the path selected.
7. THERE SHALL be no hint bar (James, 2026-11-24; hidden on Figma 07 and 11). There is no floating toolbar and no extra button.
8. EACH drag SHALL be one undo step, and every other edit here SHALL be one undo step.
9. WHILE a path is edited, each pause point SHALL stay at the same fraction of the path (`at` does not change), and objects keep moving along the new shape.
10. THE points SHALL be reachable by keyboard: Tab moves between them; arrow keys move the focused point by 1 unit (10 with Shift).

### Requirement 6: Move box, move and resize
**User story:** As a user, I want to move and resize a whole path, so that I can place it without redrawing.

Acceptance criteria
1. WHILE Move is active and a path is selected, THE SYSTEM SHALL show a thin dashed indigo box around it with one square resize handle at its bottom-right corner. The box is never part of an export.
2. WHEN the user drags inside the box (not on a point, a handle or another path's line), THE SYSTEM SHALL move the whole path. The path's centre stays inside the scene.
3. WHEN the user drags the corner handle, THE SYSTEM SHALL resize the path about its top-left corner and keep its proportions. The size never goes below 24 scene units on its shorter side.
4. Moving and resizing keep each pause point at the same fraction of the path, and object sizes do not change.
5. EACH drag SHALL be one undo step.
6. THE box SHALL be reachable by keyboard; arrow keys move the selected path by 1 unit (10 with Shift), each press one undo step.

### Requirement 7: Drawing fade
**User story:** As a user, I want other lines to step back while I draw, so that I can see what I am drawing.

Acceptance criteria
1. WHILE a Freehand draft exists, THE SYSTEM SHALL draw every other path's line and pause markers at 20% and the draft at 100%, using the render option `focusPathId` that Spec 2 built. Objects are never faded.
2. WHEN the draft finishes or is cancelled, THE SYSTEM SHALL clear the option at once.
3. THE draft SHALL be drawn by the same render function as finished paths (as a temporary path).

### Requirement 8: Sub-tool bar (Figma 11)
**User story:** As a user, I want a small bar of path actions above the wooden bar, so that I can add points, remove points and pause objects.

Acceptance criteria
1. WHILE a path is selected, THE SYSTEM SHALL show the sub-tool bar of Figma 11 (137:2556) above the wooden bottom bar with Add point, Remove point and Pause point, each with its icon exported from Figma and a text label. With no path selected, or while drawing, there is no bar.
2. THE bar SHALL read its buttons from one list (name, label, icon, tooltip), so more sub-tools can be added later without changing the bar.
3. THE active sub-tool SHALL be orange #F97316 with a tooltip above it (Figma 137:2574, no key badge): "Click a point on the path to pause there" (Pause point), "Click to add a point" (Add point), "Click a point to remove it" (Remove point). Clicking the active sub-tool again turns it off.
4. **Add point:** WHEN the user clicks on the selected path's line, THE SYSTEM SHALL add a point there without changing the shape. A ghost "+" point (Figma 07, 18px) follows the line under the pointer.
5. **Remove point:** WHEN the user clicks a point of the selected path, THE SYSTEM SHALL remove it; the curve keeps its shape as closely as it can (exactly, when the point was just added). Not possible below the minimum number of points (Requirement 5.5).
6. **Pause point:** WHEN the user clicks on the selected path, THE SYSTEM SHALL add a pause point there (1 second for every object), select it, and the existing Pause point card appears. Clicking a selected marker again removes it (as built in Spec 2). There is no hint bar (James, 2026-11-24; hidden on Figma 11): the tooltip "Click a point on the path to pause there" says what to do.
7. WHILE a sub-tool is on, dragging points, handles and the box is off, so a click always does the sub-tool's job.
8. Each use SHALL be one undo step. The active sub-tool is view state (not in undo) and turns off when the selection or the tool changes.

### Requirement 9: Keyboard, undo and access
**User story:** As a keyboard user, I want the editing keys and visible focus, so that I can work without hunting.

Acceptance criteria
1. THERE SHALL be no key that chooses a tool or a sub-tool. Escape, Delete, Backspace and the arrow keys act as in Requirements 5 and 6, and are ignored while the user types in a field.
2. Every action in this spec SHALL be one undo step, and undo and redo SHALL restore the document exactly (same data). Selection, tool, sub-tool, draft and toasts are not part of undo.
3. EVERY new control SHALL have a visible focus ring (shown only for keyboard focus), an accessible name and a 44px minimum target.
4. Text SHALL use the plain-words list: no "Bézier", "keyframe", "anchor" or "handle" on screen. "Point", "bend" and "curve" are used instead.

### Requirement 10: The new paths in the rest of the app
**User story:** As a user, I want a drawn path to behave like any other path.

Acceptance criteria
1. EVERY path, freehand or shape, SHALL get its own row at the top of the Motion Stack with a small drawing of its shape (`PathPreviewIcon`), selected when new.
2. THE engine, render and export SHALL see only the flattened points; a scene with editing data and the same scene without it SHALL render and export the same frames.
3. THE editing data (points, handles, closed or not) SHALL live on the path as editor-only data that the engine and the export ignore (like `showLine`).
4. WHEN a path is hidden (eye), its points, handles and box are not shown and it cannot be selected on the canvas; WHEN its line is hidden ("Show line" off), the points and box still show while it is selected.
5. NO user picture or data SHALL leave the browser.
