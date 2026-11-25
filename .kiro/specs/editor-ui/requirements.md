# Requirements: Editor screen (shell and right-hand panels)

## Introduction
Spec 2 builds the editor screen from the Figma designs, on top of the finished motion engine, render and export code (spec `motion-engine-export`). The screen shows a scene, plays it, and lets the user change its motion with panels. Rules come from `product.md`, `tech.md` and `design.md` (steering). Where Figma and `design.md` disagree, see `design.md` in this folder, section 9.

Figma file `S7xg55ZnXUHVwIZBs4BHq8`. Frames read: 02 Editor, path drawn (18:2127); 03 Editor, image selected (18:3679); 08 Motion feels (88:598); 11 Pen sub-tools, pause point (137:598); Components (33:1164); Motion Path row with eye (153:5153). Screenshots are saved in `docs/figma/`.

Terms: a **path** is a drawn line that objects ride on. A **pause point** is a stop on a path. A **feel** is how an object speeds up and slows down (Glide, Bounce, Zip or Steady). The **Motion Stack** is the list of paths on the left. The **document** is the data that undo and redo restore (the scene). **View state** is everything else: selection, active tool, hidden paths, playing or paused.

## Out of scope
Drawing with Freehand, Pen or shapes. The sub-tool bar and its behaviour. The start screen and templates. Several scenes, the Create new scene window and the scene picker menu. The export window (the Export button is shown but does not open anything yet). The Image card (screen 03) and the Scene card (size, colour). Adding or removing motion objects. Autosave. Mobile layout. The temporary dev page stays until Spec 4.

## Requirements

### Requirement 1: Editor screen and look
**User story:** As a seller, I want an editor that looks like the design, so that it feels friendly and I know where everything is.

Acceptance criteria
1. THE SYSTEM SHALL show the editor at the app's start address, with the dev page still reachable at `/dev`.
2. THE SYSTEM SHALL lay out the screen as in Figma frame 02: Tools panel and Motion Stack at the left, top bar at top centre, the scene in the centre with a "Scene 1" label above it, panels at the right, the wooden bottom bar at bottom centre.
3. THE SYSTEM SHALL use the #404040 background with the dark graveyard along the bottom, Inter for all text, panels in #1C1917 with 20px corners, and the colours in `design.md`.
4. WHEN the window is narrower than 1280px, THE SYSTEM SHALL show a friendly "Please open Draw Motion on a desktop" note instead of the editor.
5. THE SYSTEM SHALL start with the dev scene's data, plus two small sample paths, so the Motion Stack has more than one row.
6. THE SYSTEM SHALL keep all pictures and data in the browser. Nothing is uploaded.

### Requirement 2: Top bar
**User story:** As a user, I want undo, redo, Export and the scene name at the top, so that I can fix mistakes and find export.

Acceptance criteria
1. THE SYSTEM SHALL show Undo, Redo, an Export button and a scene picker showing "Scene 1", in the order of Figma frame 02.
2. WHEN there is nothing to undo, THE SYSTEM SHALL show Undo as disabled. THE SYSTEM SHALL do the same for Redo.
3. WHEN the user presses Undo or Redo, THE SYSTEM SHALL restore the document from the history (Requirement 12) and keep the selection if the selected path still exists.
4. THE SYSTEM SHALL show Export and the scene picker as not yet available (disabled, with a tooltip "Coming soon"). Pressing them SHALL do nothing.

### Requirement 3: Bottom bar and play
**User story:** As a user, I want to play and pause my motion, so that I can see how it moves.

Acceptance criteria
1. THE SYSTEM SHALL show the wooden bar with two web reels, a "Create new scene" button and a round Play button, as in Figma.
2. THE SYSTEM SHALL show "Create new scene" as not yet available (disabled, tooltip "Coming soon").
3. WHEN the user presses Play, THE SYSTEM SHALL play the scene and change the button to Pause. WHEN the user presses Pause, THE SYSTEM SHALL hold the scene at the current moment.
4. WHEN a scene without loop has finished and the user presses Play, THE SYSTEM SHALL start again from the beginning.
5. WHEN the user presses the Space key and no text field has focus, THE SYSTEM SHALL do the same as pressing the Play button.
6. THE SYSTEM SHALL start in the playing state, as the dev page does, so a judge sees movement at once.

### Requirement 4: Tools panel (display and selection only)
**User story:** As a user, I want to see the tools and pick one, so that I know what is coming.

Acceptance criteria
1. THE SYSTEM SHALL show the Tools panel with Move, Freehand, Pen and a row of four shape buttons (square, circle, star, spiral), as in Figma.
2. WHEN the user chooses Move, Freehand or Pen, THE SYSTEM SHALL mark exactly one of them as active. Move SHALL be white, Freehand indigo (#6366F1) and Pen orange (#F97316), as in the Figma Components frame.
3. THE SYSTEM SHALL start with Move active.
4. THE SYSTEM SHALL NOT draw anything when a tool is active. The canvas SHALL ignore tool choice in this spec.
5. THE SYSTEM SHALL show the four shape buttons as not yet available (disabled, tooltip "Coming soon").
6. THE SYSTEM SHALL keep the active tool out of the undo history.

Property-based tests: after any sequence of tool choices exactly one tool is active, and the document and history are unchanged.

### Requirement 5: Motion Stack and path selection
**User story:** As a user, I want a list of my paths, so that I can pick the one I want to change.

Acceptance criteria
1. THE SYSTEM SHALL list every path of the scene as one row, in scene order, with a small drawing of the path, a drag dots mark and an eye button, as in Figma.
2. WHEN the user clicks a row, THE SYSTEM SHALL select that path and show its panels at the right at once.
3. THE SYSTEM SHALL show the selected row in white and the others in grey, as in Figma frame 02.
4. WHEN the scene has no paths, THE SYSTEM SHALL show the "Um... nothing is moving yet!" empty card from the Components frame.
5. THE SYSTEM SHALL NOT reorder rows when the user drags them (the drag dots are only shown; reordering comes later).
6. THE SYSTEM SHALL start with the first path selected.
7. THE SYSTEM SHALL keep the selection out of the undo history.

### Requirement 6: Layer visibility (eye toggle)
**User story:** As a user, I want to hide a layer, so that I can look at the others without it.

Acceptance criteria
1. THE SYSTEM SHALL show an eye button on every Motion Stack row. A visible layer shows an eye icon. A hidden layer shows an outline eye-closed icon, not an eye with a slash.
2. WHEN the user presses the eye button, THE SYSTEM SHALL switch that layer between Visible and Hidden and change nothing else.
3. WHILE a layer is Hidden, THE SYSTEM SHALL draw the little path drawing in its row at 15% opacity. The row keeps its normal colour, and THE SYSTEM SHALL NOT add any outline or border to the row or its buttons because of it.
4. WHILE a layer is Hidden, THE SYSTEM SHALL draw nothing of it on the canvas: not its path line, its start and end marks or its pause markers, and not the objects on that path.
5. THE SYSTEM SHALL keep a layer hidden until the user shows it again.
6. THE SYSTEM SHALL leave hidden layers out of the exported video (the export draws the scene without them, through the same `withoutHidden` function as the preview). THE SYSTEM SHALL NOT draw any path line in an exported video.
7. THE SYSTEM SHALL give the eye button an accessible name ("Hide path" or "Show path"), a pressed state in the markup (`aria-pressed`), a 44px click area and a visible keyboard focus ring that appears for keyboard use only (`:focus-visible`), never on a mouse click.
8. THE SYSTEM SHALL keep visibility out of the undo history (it is view state) and SHALL NOT change the engine's path data.
9. THE SYSTEM SHALL show no outline or border on a Motion Stack row or its buttons except the 2px indigo (#6366F1) border on the selected row.

Property-based tests: for any scene and any set of hidden layers, (a) a hidden layer draws nothing at all, so the picture equals the picture of the scene without those layers, (b) the export picture leaves the same layers out, (c) hiding every layer leaves only the background, (d) showing a layer again brings back the same picture, (e) pressing the eye twice gives back the same hidden set, (f) pressing the eye on one layer never changes another layer's state.

### Requirement 7: Canvas preview
**User story:** As a user, I want to see my scene moving in the middle of the screen, so that I know what the video will look like.

Acceptance criteria
1. THE SYSTEM SHALL draw the scene on one HTML canvas with the existing `renderScene` function, at the scene's own proportions, scaled to fit the centre area.
2. THE SYSTEM SHALL show path lines and pause markers on the canvas (`showPaths` true) except for hidden layers. Path lines and pause markers SHALL be indigo (#6366F1). THE SYSTEM SHALL NOT draw any text label on the canvas for a pause point.
3. WHEN playing, THE SYSTEM SHALL advance time frame by frame with one `PoseCache`, and SHALL restart the cache when a setting changes, so smoothing gives the same result as in export.
4. WHEN a setting changes while paused, THE SYSTEM SHALL redraw the current moment at once.
5. THE SYSTEM SHALL show an SVG layer above the canvas only for editing marks: one clickable circle per pause point of every visible path, plus a ring on the selected one.
6. WHEN the user clicks a pause point on the canvas that is not selected, THE SYSTEM SHALL select that path and that pause point. WHEN the user clicks the selected pause point again, THE SYSTEM SHALL remove it (one undo step). WHEN the user clicks an empty part of the canvas, THE SYSTEM SHALL clear the selected pause point and keep the selected path.
7. THE SYSTEM SHALL NOT show a "Feel: <name>" badge or any other label on the scene. The Feel card shows the feel. (The badge in Figma frame 08 was removed by James on 2026-11-23.)
8. IF a picture is missing, THEN THE SYSTEM SHALL show the existing placeholder and SHALL NOT throw.
9. THE SYSTEM SHALL keep the preview's moving time out of the Zustand store (it changes every frame).

Property-based tests: the fit-to-box scale keeps the scene's proportions and never exceeds the box; the click position maps back to the scene position within a pixel (round trip).

### Requirement 8: Path card (right panel)
**User story:** As a user, I want to see what rides on my path and set the gap between objects, so that they look like a train.

Acceptance criteria
1. WHEN a path is selected, THE SYSTEM SHALL show the Path card as in Figma node 36:1627: a header with the title "Path" and, on the right, the "Show line" switch (Requirement 17); then the tray with the "Image" and "Shape" add tiles first, in that order, followed by the objects on the path in train order; then the Spacing slider.
2. THE SYSTEM SHALL show the "Image" and "Shape" add tiles and the small remove marks on the object tiles as not yet available (disabled, tooltip "Coming soon").
3. WHEN the user moves the Spacing slider, THE SYSTEM SHALL set the path's spacing (0 to 100) and the scene SHALL move with the new spacing.
4. THE SYSTEM SHALL show an accessible name and a value text on the slider ("Spacing, 12 percent") without a visible number.
5. WHEN no path is selected, THE SYSTEM SHALL NOT show the Path card.

Property-based tests: for any slider input the stored spacing is within 0-100 and is passed to the engine unchanged.

### Requirement 9: Feel card (right panel)
**User story:** As a user, I want to pick how my objects speed up and slow down, so that the motion feels right.

Acceptance criteria
1. WHEN a path is selected and no pause point is selected, THE SYSTEM SHALL show the Feel card as in Figma frame 08 (node 88:2375): the title "Feel" with no subtitle, then one row of four small tiles, each a small curve above the feel's name (Glide, Bounce, Zip, Steady) with no description text. THE SYSTEM SHALL NOT offer Float (removed from the engine on 2026-11-23).
2. THE SYSTEM SHALL mark the path's current feel in indigo and set the feel when the user presses an option.
3. WHEN a pause point is selected, THE SYSTEM SHALL show the Pause point card in place of the Feel card (Figma frame 11 shows no Feel card).
4. THE SYSTEM SHALL give each tile an accessible description in plain words (Glide: eases in and out; Bounce: overshoots, settles; Zip: fast start, soft stop; Steady: same speed all the way), read by screen readers and shown as a tooltip, not as text on the tile.
5. THE SYSTEM SHALL use the words "feel", "path", "speed", "smooth". It SHALL NOT use "easing", "keyframe" or "Bézier".

### Requirement 10: Pause point card (right panel)
**User story:** As a user, I want to choose how long each object stops at a pause point, so that I can show one product longer than the others.

Acceptance criteria
1. WHEN a pause point is selected, THE SYSTEM SHALL show the Pause point card between the Path card and the Motion panel, as in Figma frame 11.
2. THE SYSTEM SHALL show a close button ("x") at the top right of the card header, as in Figma frame 11 (node 137:598). WHEN the user presses it, THE SYSTEM SHALL remove the selected pause point and clear the pause selection (one undo step). THE SYSTEM SHALL NOT show a position text or a Remove link at the bottom of the card.
3. THE SYSTEM SHALL list every object on the path, in train order, with its picture, its name and a chip showing its hold ("1.5s"). THE SYSTEM SHALL NOT show a "Passes" chip.
4. WHEN an object's hold is 0 seconds, THE SYSTEM SHALL hide its chip and fade its row. An object with 0 seconds passes through the pause point without stopping.
5. THE SYSTEM SHALL give every object the pause point's own seconds as its hold until the user changes it.
6. WHEN the user presses an object row, THE SYSTEM SHALL select that row (indigo outline) and the stepper SHALL edit that object. THE SYSTEM SHALL select the first object when the card opens.
7. THE SYSTEM SHALL show a seconds stepper, as in Figma node 137:2578: a minus button, the number with "sec" beside it, and a plus button (step 0.5, from 0 to 10). THE SYSTEM SHALL name the stepper for the selected object for screen readers ("Seconds for SALE"). THE SYSTEM SHALL NOT show quick-pick buttons (the updated Figma card has none).
8. WHEN the user changes the seconds for an object, THE SYSTEM SHALL store them as that object's own hold: 0 as `{ stops: false }`, any other value as `{ stops: true, seconds }`. IF the new hold equals the point's own seconds, THEN THE SYSTEM SHALL remove the object's override.
9. THE SYSTEM SHALL NOT show a separate stop or pass switch or button.
10. THE SYSTEM SHALL make every change here part of the undo history, one step per change.
11. THE SYSTEM SHALL make the changes show in the preview at once, with the objects holding exactly as the engine says.

Property-based tests: after any sequence of stepper, pick and remove actions, every hold is 0 or within 0.5-10, no stored override equals the default, and the rows' hold (and whether the chip shows) equals the engine's own answer for that object; an object with 0 seconds never holds in the engine's timeline; the total trip time equals moving time plus the sum of holds (engine rule).

### Requirement 11: Motion panel (right panel)
**User story:** As a user, I want a few simple controls for how the motion runs, so that I do not need a timeline.

Acceptance criteria
1. WHEN a path is selected, THE SYSTEM SHALL show the Motion panel with Smoothness and Speed sliders and Loop and Reverse switches, as in Figma.
2. WHEN the user moves Smoothness, THE SYSTEM SHALL set smoothness from 0 to the engine's maximum (0.99) in a straight line over the slider's range.
3. WHEN the user moves Speed, THE SYSTEM SHALL set speed from 0 to 100.
4. WHEN the user switches Loop or Reverse, THE SYSTEM SHALL set the path's loop or reverse and the preview SHALL follow at once.
5. THE SYSTEM SHALL NOT show Face Direction in this panel (Figma places it in the Image card, which is out of scope). The path's existing face-direction value SHALL stay unchanged.
6. THE SYSTEM SHALL add one undo step for one finished slider drag, not one per pixel.
7. THE SYSTEM SHALL give each slider an accessible name and a value text ("Speed, 40 percent").

Property-based tests: slider position to smoothness and back is stable (round trip within 0.01); every input leaves speed within 0-100 and smoothness within 0-0.99; a drag of any number of moves adds exactly one history step.

### Requirement 12: Document store and undo/redo
**User story:** As a user, I want undo and redo that just work, so that I am not afraid to try things.

Acceptance criteria
1. THE SYSTEM SHALL keep the document in a Zustand store in `src/store`, and keep selection, active tool, hidden paths and playing state in the same store but outside the document.
2. WHEN the document changes, THE SYSTEM SHALL push a snapshot of the previous document onto the undo list (at most 50) and clear the redo list.
3. WHEN the user undoes, THE SYSTEM SHALL restore the previous snapshot and put the current one on the redo list. Redo SHALL do the reverse.
4. IF the undo list is full, THEN THE SYSTEM SHALL drop the oldest snapshot.
5. THE SYSTEM SHALL NOT add a history step for a change of selection, tool, visibility or playing state.
6. WHEN a change leaves the document equal to what it was, THE SYSTEM SHALL NOT add a history step.
7. THE SYSTEM SHALL treat document values as immutable (a new object for every change, so snapshots never change afterwards).
8. WHEN the user presses Cmd or Ctrl + Z (and Shift for redo) and no text field has focus, THE SYSTEM SHALL undo (or redo).
9. THE SYSTEM SHALL pass the document's data to the engine and render code without changing their shape (`Scene`, `Path`, `PausePoint`).

Property-based tests: for any list of edits, undoing all of them gives the first document and redoing all of them gives the last; history length never exceeds 50; the list of undo steps equals the number of edits that really changed something; changing view state never changes the history.

### Requirement 13: Accessibility, words and screen size
**User story:** As any user, I want controls I can reach and read, so that the editor works for me.

Acceptance criteria
1. THE SYSTEM SHALL give every control a visible focus ring, a 44px minimum target, and an accessible name.
2. THE SYSTEM SHALL be usable by keyboard for tools, rows, eye buttons, play, undo, redo and all right-hand controls.
3. THE SYSTEM SHALL use plain words in all text and SHALL NOT use banned jargon (see `product.md`).
4. THE SYSTEM SHALL keep all colours inside the `design.md` palette, plus the danger colours decided in `design.md` of this spec (section 9).
5. WHILE the user's system asks for reduced motion, THE SYSTEM SHALL stop decorative animation (bats, web sway) but SHALL keep the scene preview moving.

### Requirement 14: Visual check against Figma
**User story:** As the designer, I want proof that the build matches my frames, so that I can sign it off.

Acceptance criteria
1. THE SYSTEM SHALL be compared with each of the Figma frames 02, 03 (left side and canvas only), 08, 11 (without the sub-tool bar) and the Components frame at 1440 x 1024, panel by panel.
2. THE SYSTEM SHALL record the result of each panel (match, or what differs and why) in `docs/VISUAL_CHECK.md`.
3. IF a difference is not decided, THEN THE SYSTEM SHALL list it for the designer instead of choosing silently.

### Requirement 15: Reorder paths (layer order)
**User story:** As a user, I want to drag my motion paths up and down in the Motion Stack, so that I choose which one sits on top.

Acceptance criteria
1. THE SYSTEM SHALL treat the four dots on a Motion Stack row as a drag handle.
2. WHEN the user drags a row by its handle, THE SYSTEM SHALL show a drop line where the row will land, and SHALL keep the dragged row selected.
3. WHEN the user drops the row, THE SYSTEM SHALL move that path to the new place in the scene's list, as one undo step. WHEN the user presses Esc during the drag, THE SYSTEM SHALL cancel it and change nothing.
4. THE SYSTEM SHALL use the order as the layer order: a row higher up draws on top of the rows below it, on the canvas and in the exported video.
5. WHEN the handle has focus and the user presses Alt or Option + Up or Down, THE SYSTEM SHALL move the row one place up or down (one undo step each), keep it selected and keep the handle focused. At the top or bottom edge nothing happens.
6. THE SYSTEM SHALL announce the move to screen readers ("Path 2 moved to place 1 of 3").
7. THE SYSTEM SHALL never lose or repeat a path or an object when reordering.

Property-based tests: any sequence of moves keeps the same set of paths and objects with no duplicates; a move and its reverse restore the order; the layer order puts lower rows first in the draw order.

### Requirement 16: Zoom and pan the workspace
**User story:** As a user, I want to zoom and move around the workspace like in Figma or Canva, so that I can see small details and big scenes.

Acceptance criteria
1. THE SYSTEM SHALL start with the scene at "fit" (as it is drawn today).
2. WHEN the user holds Cmd (Mac) or Ctrl and turns the wheel or pinches on a trackpad, THE SYSTEM SHALL zoom around the pointer, so the spot under the pointer stays under it.
3. WHEN the user presses Cmd or Ctrl + plus or minus, THE SYSTEM SHALL zoom in or out around the centre of the workspace. WHEN the user presses Cmd or Ctrl + 0, THE SYSTEM SHALL return to fit.
4. WHEN the user scrolls with the wheel or a trackpad (without Cmd or Ctrl), THE SYSTEM SHALL pan the workspace. WHEN the user holds Space and drags, THE SYSTEM SHALL pan, with a hand cursor.
5. THE SYSTEM SHALL keep the zoom between 10% and 800%.
6. THE SYSTEM SHALL zoom and move only the scene and the positions of the dot grid. THE SYSTEM SHALL keep the same size on screen at every zoom: the dots (2px), all panels and bars, the path line width, the start ring and end dot, the pause markers and their click targets, and selection outlines.
7. THE SYSTEM SHALL map a click to the scene position within 1px at any zoom and pan.
8. THE SYSTEM SHALL keep zoom and pan out of the undo history and out of the export. THE SYSTEM SHALL show the zoom level and a Fit button.

Property-based tests: zoom then the inverse zoom returns the same view; the point under the pointer stays put; click-to-scene round trip within 1px; zoom stays inside 10% to 800%.

### Requirement 17: Show line switch and drawing fade
**User story:** As a user, I want to hide one path's line while I edit, and see the new line clearly while I draw it.

Acceptance criteria
1. THE SYSTEM SHALL show a "Show line" switch at the right of the Path card header, in the style of the Loop and Reverse switches, on by default.
2. WHEN the user turns "Show line" off, THE SYSTEM SHALL hide that path's line, its start and end marks and its pause markers on the canvas. THE SYSTEM SHALL keep its objects moving and SHALL NOT change any other path.
3. THE SYSTEM SHALL store the setting with the path and make each change one undo step.
4. THE SYSTEM SHALL show the tooltip "Hide this path's line while you edit. It never appears in your video."
5. THE SYSTEM SHALL NOT draw any path line in the exported video, whatever the switch says.
6. WHERE a render option `focusPathId` is set, THE SYSTEM SHALL draw the lines and pause markers of every other path at 20% opacity and the focused path at 100%. THE SYSTEM SHALL NOT fade objects.
7. THE SYSTEM SHALL leave `focusPathId` unset in this spec (Spec 3 sets it while a Freehand or Pen path is being drawn and clears it when the drawing ends or is cancelled).

Property-based tests: Show line off on one path never changes what is drawn for other paths and never changes an object's pose; the fade draws other guides at 20% and the focused one at 100% with identical object calls.

### Requirement 18: Replace a picture
> Replaced 2026-11-25 (James): picture tiles no longer have a "replace" overlay. A click anywhere on a tile selects the object and opens its card; a picture is replaced only with "Replace Image" in the Image card (Spec 4, objects-scenes-export R4.1, R4.2, R4.9). Criteria 1, 2, 5 and 6 below no longer apply; 3 and 4 still hold for "Replace Image".

**User story:** As a seller, I want to swap the photo of an object on my path, so that I can try another picture without losing its place.

Acceptance criteria
1. WHEN the pointer is on a picture tile in the Path card, or the keyboard is in it, THE SYSTEM SHALL show a dark overlay (#15121E at 50%) with a "replace" button, as in Figma "Hover on added objects" (193:18316). THE SYSTEM SHALL show the button in #4F46E5 while the pointer is on it. The remove mark SHALL stay on top of the overlay.
2. WHEN the user presses "replace", THE SYSTEM SHALL open a file picker that offers pictures only.
3. WHEN the user chooses a picture, THE SYSTEM SHALL replace that object's picture and keep its place in the train, its path and its settings, as one undo step. THE SYSTEM SHALL keep the picture in the browser and SHALL NOT upload it.
4. IF the chosen file is not a picture, THEN THE SYSTEM SHALL change nothing and say so.
5. THE SYSTEM SHALL show no overlay on shape and text tiles, because they have no picture to swap.
6. THE SYSTEM SHALL give the "replace" button a 44px click area.

Property-based tests: any run of replacements keeps every object's id, path and order; only picture ids change.

