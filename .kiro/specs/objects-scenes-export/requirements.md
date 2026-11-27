# Requirements: Objects, scenes, start screen and export (Spec 4)

## Introduction
Spec 4 finishes the MVP of `product.md`: put things on the paths (pictures, shapes, text), change them, set a scene's size and colour, have several scenes like slides, start from the start screen with a format and a template, and export the scene as an MP4 or a GIF. It builds on the motion engine and export code (Spec 1), the editor screen (Spec 2) and the drawing tools (Spec 3). Rules come from `product.md`, `tech.md` and `design.md`. **Figma is the source of truth.** The Spec 4 list in `docs/SPEC3_NOTES.md` and the decisions in `docs/DECISIONS.md` are folded in.

Demo story (`product.md`): Mary picks Reel 9:16, opens Product reveal, swaps in her shoe photo and exports an MP4 in under two minutes.

Figma file `S7xg55ZnXUHVwIZBs4BHq8`, page "Draw Motion — use this" (the only page to read from; renamed by James on 2026-11-25, node ids unchanged; ignore "Draw Motion — Haunted"). Frames: 00 Start screen (78:598); 01 Editor, empty (18:600, Scene card); 03 Image selected (18:3679, Image card); 05 Create new scene (78:830) and the New scene window (79:7603); 07 and 11 (85:2422, 137:598: Text tile in the Path card, Direction in the Motion panel); 09, 09b, 09c Export settings, rendering, done (89:978, 89:2497, 89:3985). Screenshots in `docs/figma/` (`00-start-screen.png`, `01-editor-empty.png`, `03-image-selected.png`, `05-create-new-scene.png`, `09-export-settings.png`, `09b-export-rendering.png`, `09c-export-done.png`). Exact values are read from each node at the start of each UI task.

Terms: a **motion object** (on screen: "object") is what moves on a path: a picture, a shape or text. A **scene** is one video: its size, background colour, paths and objects. A **project** is all scenes. The **current scene** is the one on the canvas.

## Out of scope
- Trail (dropped). Tool shortcut keys. Accounts, login, server rendering, audio, collaboration, Lottie or CSS export, background removal, mobile layout (`product.md`).
- Duplicate or delete a path, keyboard rotate (Should-have list; not in Spec 4 unless James adds them). Autosave is in (Requirement 11, James 2026-11-25).
- Uploading pictures anywhere: every picture stays in the browser.
- Deleting the 11 unused asset files: decided after Spec 4 (James).

## Requirements

### Requirement 1: Start screen (Figma 00)
**User story:** As Mary, I want to pick a format and a template, so that I start from something that already moves.

1. THE SYSTEM SHALL open on the start screen (final design v8, James 2026-11-26: Figma 310:598 Reel picked, 312:5483 Post, 312:5904 Wide): the Draw Motion logo (307:24158, the ghost with the pen and the hand-drawn wordmark, an SVG with the words as outlines) at the top centre; the purple banner "What are you making today?" with the size cards Reel 9:16 "TikTok, Reels, Status" (picked), Post 4:5 "IG & Facebook feed", Wide 16:9 "YouTube & websites" and a dashed "+ Custom size" (the picked card solid white with a soft shadow and dark text, the others see-through white with white text; the spider webs inside the banner corners; no "Best for..." line); "Pick up where you left off" (R1.6); and "Start with a template" with Blank canvas, Product reveal, Price-tag drop, Phone slide-in and Logo pop, each a square tile (188 x 188, #1C1917, 14 px corners) with a flat screen at the picked size (Reel: a tall screen with a small Instagram logo, three round icons and two caption bars; Post: a white feed card with the logo and a grey line, the 4:5 picture and two grey lines; Wide: a white video card with the YouTube logo, the 16:9 picture and two grey lines; Blank canvas: a dashed outline of the shape with a round +), the template drawn in it and cut to fill, then its name and length line ("3s · Plays once", "2s · Loops" and so on).
2. WHEN the user hovers or focuses a template tile, THE SYSTEM SHALL play its motion in the tile and show a purple edge and a "Use template" button across it. Reduced motion: a still picture.
6. WHEN a project is saved, THE start screen SHALL show "Pick up where you left off": a card with the saved project's scene drawn small, its name (the name of the scene that was on the canvas; projects have no name of their own), size, scene count and edited time ("Reel 9:16 · 2 scenes · edited 5 min ago"), and Continue, which opens it in the editor (R11.2). With nothing saved the row is hidden.
7. (James, 2026-11-27; replaces "short windows scroll") THE start screen SHALL never scroll, either way. Everything fits in the window at once: logo, banner with the size cards, "Pick up where you left off", the templates and the start screen's own graveyard (Figma 333:6305: a 30 px ground strip along the bottom and two small groups at the far edges, graves on the left about 157 px wide and graves with a pumpkin on the right about 170 px wide; the middle is clear; the editor keeps its own graveyard). The design height is 831 (Figma 310:598): a 1440 x 831 window shows it exactly like Figma. A shorter window shrinks first the gaps between sections, then the template tiles (down to about 150 px) with the banner and text scaling with them; the template names always sit above the ground and clear of the edge groups. A taller window keeps the Figma size, centres the content and keeps the graveyard at the very bottom. It works from 1280 x 720 up.
8. Shooting stars (James, 2026-11-26) SHALL rain across the start screen's night sky, a few at a time, behind the logo, the banner and the cards, using the editor's star and flight. They are never in an export, pause in a hidden tab and are off with reduced motion.
9. (James, 2026-11-27; Figma 338:7960, slide 1 over the start screen 338:7594) THE first time someone visits, THE SYSTEM SHALL show the intro guide over the start screen on the shared dim and blur: five slides, each 520 wide, #1C1917, 20 px corners, the shared window shadow; the top 240 px the slide's Figma illustration (banner gradient and picture; slide 1 the ghost with its pen, outlined #0B113C, on the #D2D3FF glow, the only glow, with soft white rays spreading from behind it on top of the glow (Figma 344:7737); slide 4 the four feel chips as one centred row; slide 5 the MP4 card with two white 50% cards fanned behind it, tilted left and right), then "N of 5", the title (Inter Bold 24), one line (15, white at 80%), the progress dots and Skip (white 8%) and Next (#6B3FD8); the last slide only "Start creating". Enter or → goes on, ← back, Escape skips; focus stays inside and the window itself takes focus on opening, so no focus ring shows until Tab. Skip, Escape or "Start creating" remembers it in browser storage and it never shows again (storage that fails counts as not seen). No slide-in with reduced motion. Dev: `?guide=1` always shows the guides, `?guide=0` never.
10. (James, 2026-11-27; Figma 337:6407, 337:8385, 337:10343, 337:12321, 337:14299, bubble 336:7334) THE first time someone opens the editor after the intro guide, THE SYSTEM SHALL run the step tour once (same browser memory): five steps, each dimming the screen (black at 55%) except its target, which gets a 2 px #9B7BFF ring with 12 px corners 6 px around it. Targets in order: "Draw a path", the Image tile, the first feel (Glide), "Add a pause", Export. A bubble (300 wide, #32302E, 16 px corners) sits beside the target as in each frame (right of it on step 1, left on steps 2-4, under Export on step 5) with a #32302E pointer at the target, "N of 5", the title (Bold 17), the text (14, white at 85%), the dots, Skip and Next ("Done" on the last). The ghost peeks over the bubble's top-right corner (mirrored on steps 1 and 5, as in Figma) and floats 4 px up and down every 2.5 s, ease-in-out, without stopping; still with reduced motion. A step moves on by itself when the user does it (draws a path, adds an image, picks a feel, adds a pause, opens Export); Skip or Done ends the tour. The dim lets clicks through. Steps 2-4 select a path when none is, so the Path panel shows; with no path at all the tour goes to Export. The tour waits while a window or the Export popover is open and is never in an export.
11. (James, 2026-11-27; Figma "Ghost tooltips" 338:8100) EVERY hover tooltip SHALL be the one shared tooltip (`src/ui/Tooltip`): black at 90%, 8 px corners, Inter Medium 12 white, the text 40 px in, a shortcut in white at 50% ("Undo ⌘Z"; Ctrl+Z off a Mac), and the small ghost without its pen (outline #070707, about 33 px) peeking out above the top-left corner. Today: the logo's "Back to start screen", Undo and Redo, and the preset path tiles.
3. WHEN the user clicks a template card or "Use template", THE SYSTEM SHALL open the editor with that template's scene in the chosen format. Blank canvas opens an empty scene.
4. "+ Custom size" SHALL open the Custom size window (James, 2026-11-26; Figma 321:6020): "Custom size" and a close x; Width and Height boxes with "px" inside and a button to keep the ratio; the line "Between 200 and 3,840 px. Your video will be W × H." (odd numbers round up to even, as an MP4 needs even sizes, and the line shows the result); a live preview of the shape labelled "1200 × 800 · 3:2"; Cancel and "Use this size", greyed out until both numbers are valid. Enter confirms, Escape closes, focus stays inside. "Use this size" SHALL open the editor straight away with a blank scene at that size. The last custom size is remembered in the browser and the Custom card shows it ("1200 × 800"). Behind every window (Custom size, New scene, Export, and any window added later) the page SHALL be dimmed by one shared style: black at 70% (321:6262) and a background blur (James, 2026-11-26, later); every window has the same soft drop shadow as the New scene window. The New scene window keeps its own width and height fields (16 to 4096).
5. THE editor SHALL be reachable from the start screen only; the address `/` shows the start screen and the dev page stays at `/dev`.

### Requirement 2: Templates
**User story:** As a seller, I want ready motions, so that I only swap in my product.

1. EACH template SHALL be data only (`src/templates/`): paths (curves drawn as plain paths; no editable points), objects, feel, motion settings and pauses, for each format.
2. THE pictures in templates SHALL be the Figma pictures, exported from Figma and stored in the app (the sneaker, the price tag, the phone, the logo sun).
3. A template's motion SHALL fit the chosen format (the paths are laid out for each of Reel, Post and Wide; Custom uses the closest one, scaled to fit).
4. Opening a template SHALL be one starting document: undo cannot go back past it.

### Requirement 3: Adding and removing objects (Objects section of the Path panel, R13)
**User story:** As a user, I want to put my photo, a shape or a word on a path.

1. THE Objects section of the Path panel SHALL show the add tiles Image, Shape and Text (Figma 262:3972) in place of the disabled ones (they are on screen since R13, still disabled).
2. Image SHALL open the browser's file picker (PNG, JPEG, WebP, SVG; up to 20 MB) and add the picture to the selected path at its picture's proportions, 25% of the scene's shorter side on its longer side. The picture never leaves the browser.
3. Shape SHALL add a square shape in Blue #6366F1 (the user changes it in the Shape card, Requirement 5).
4. Text SHALL add the word "Text" in Poppins Bold, dark #17121F (James, 2026-11-25: was white, which vanished on a white scene), 48 px, which the user changes in the Text card (Requirement 5).
5. EACH new object SHALL go to the end of the path's train (its place in the spacing order), be selected, and its card shows. One undo step.
6. THE x on a tile SHALL remove that object. One undo step. The tiles' disabled look and "Coming soon" go.
7. A path may carry up to 12 objects (the Objects section shows them in rows of four, Figma 262:3972).

### Requirement 4: Selecting an object and the Image card (Figma 03; card simplified 2026-11-25, "Object cards — simplified, dark" 269:2428, Image 272:2511)
**User story:** As a user, I want to click my photo and change it.

1. WHEN the user clicks an object on the canvas (Move tool) or its tile, THE SYSTEM SHALL select it: a box with four corner handles round it (Figma 03), and the right panel shows its card in place of the Path panel.
2. THE Image card SHALL show only "Replace Image", the "Turn with the path" switch ("Faces the way it moves") and "Remove from path" (Figma danger colours #FCA5A5 and #7F1D1D). No Width, Height or Rotate fields and no "More options" (James, 2026-11-25).
3. Size is changed on the scene only: dragging a corner handle of the object's box resizes it (a picture keeps its proportions; 8 to 4096 px). An object rides its path at its centre, so it grows from the centre: the dragged corner follows the pointer and the opposite corner moves the same amount (task 7). While a corner or the turn ring is held, the preview holds still and plays again on release.
4. Turning is done on the scene only: moving the pointer just outside a corner of the object's box and dragging rotates it on top of its motion (Shift: 15 degree steps), like the path box. It is stored as the object's `rotation`.
5. "Turn with the path" on SHALL turn the object along the path as it moves; off keeps it upright (the old "Face Direction"). It is per object (James, 2026-11-25); a path's old setting is the default for objects that have none.
6. Each resize or rotate drag SHALL be one undo step. The object box looks like the path box (R14.1).
7. Clicking away, Escape, the path's line, or the "‹ Path n" button above the card (R13.5) SHALL go back to the Path panel (Spec 3 rules). The button's hover is #2A2622, darker than the #404040 page, and its arrow steps 2 px left (James, 2026-11-26).
8. Keyboard (James, 2026-11-25): with an object selected, + and - SHALL make it 10% bigger or smaller (8 to 4096 px, text 8 to 400) and [ and ] turn it 15 degrees left or right. Each press is one undo step. Cmd or Ctrl with + and - stays the zoom; typing in a field leaves the keys alone. If a shortcuts help is added, it lists them (`OBJECT_SHORTCUTS`).
9. Object tiles (James, 2026-11-25; replaces Spec 2 R18.1): a picture tile SHALL have no "replace" label or overlay. A click anywhere on any tile SHALL select that object: its box shows on the scene and its card opens. A picture SHALL be replaced only with "Replace Image" in the Image card (same place in the train, same settings, one undo step, nothing uploaded; a file that is not a picture changes nothing and says so). The x on the tile still removes the object.

### Requirement 5: Shape card and Text card (Figma "Object cards — simplified, dark (25 Nov)" 269:2428: Shape 272:2512, Text 272:2513; was 252:1277 and 252:1420)
**User story:** As a user, I want to change a shape or a word.

1. THE Shape card SHALL show: Shape (Square, Circle, Star, Triangle, the chosen one indigo), Color (the swatches: White, Black, Blue #6366F1, Golden Yellow #F59E0B, Pink #D946EF, Green #22C55E, and the Custom colour swatch, Requirement 7b, in place of Violet), "Turn with the path", and Remove from path. No Width, Height or Rotate fields and no "More options"; choosing another shape keeps the spot, size and timing.
2. A shape is resized on the scene by its corner handles; width and height change apart (a circle can become an oval), 8 to 4096 px each. It is rotated on the scene like a picture (R4.4).
3. THE Text card SHALL show: Text (the words, one line, up to 40 letters; the scene changes as you type), then "Font and size" on ONE row: the Font field (170 px), the size field (64 px, 8 to 400, arrow keys step it) and a B button (44 px, indigo when bold), then Color (the same swatches, with Custom colour), "Turn with the path", and Remove from path. Text is rotated on the scene like a picture.
6. **Font menu** (James, 2026-11-25; Figma "Font menu" 258:5828): the Font field opens a menu with a search box "Search all Google Fonts", a Popular section with Inter, Poppins, Bebas Neue, Playfair Display and Pacifico, each shown in its own typeface (the chosen one indigo with a tick), then "All fonts": every Google Fonts family, alphabetical, filtered by the search.
7. THE list of families SHALL be bundled with the app (no API key). A font is loaded from Google Fonts only when it is chosen or shown in the menu; until it has loaded its name shows in Inter.
8. New text SHALL default to Poppins Bold.
9. B SHALL switch bold on and off (one undo step). For a font with only one weight (Bebas Neue, Pacifico) B is disabled.
10. THE export SHALL wait until every font used in the scene has loaded, so the video uses it. IF a font cannot load (offline), THEN the text is drawn in Inter and the export window says which font fell back.
11. THE chosen font SHALL be saved with the project (autosave).
12. **All fonts in their own look** (James, 2026-11-26): each "All fonts" name SHALL show in its own typeface as it scrolls into view. Rows in view (IntersectionObserver) load 10 at a time, one Google Fonts request per batch, using `text=` so only the letters of the names are fetched. A row shows in Inter until its look arrives, then swaps; its height stays 34 px so nothing jumps. A row that leaves view within 150 ms is skipped. A name is asked for once (cached); offline or a failure keeps it in Inter. These looks are separate from the real font: a font is fully loaded only when it is picked (or used in the scene).
4. Triangle is a new shape: it points up and is drawn by the render code like the others.
5. Each change SHALL be one undo step (typing in a field: one step when the field loses focus or Enter is pressed).

### Requirement 6: Direction and "Back and forth" (Figma 262:4060; done with R13)
**User story:** As a user, I want objects to go the other way along my path without redrawing it.

1. "More options" in the Path panel SHALL show Direction with Forward (default) and Backward (Figma 262:4164).
2. Backward SHALL run the objects from the path's end to its start. Pause points stay at their places. Loop and Back and forth work as before, from the other end.
3. Direction SHALL be part of the path's motion settings, one undo step, and the same in the preview and the export.
4. THE "Reverse" switch SHALL be renamed "Back and forth" (Figma 36:1723) everywhere on screen. It still plays the path to the end and back again (the engine's `reverse`). Both Direction and Back and forth stay (James, 2026-11-25).

### Requirement 7: Scene card (Figma 01)
**User story:** As a user, I want to set my video's size and background.

1. WITH no path or object selected, THE right panel SHALL show the Scene card (Figma 01, "Right Panel/Scene" 36:1576): Width, Height with a px button, and Color with the solid swatches of Requirement 5 (ending in Custom colour) and 7 gradients at 135 degrees, read from Figma 01: #FF5F6D to #FFC371, #FF6E7F to #BFE9FF, #3D7EAA to #FFE47A, #EECDA3 to #EF629F, #FCC500 to #FB4B00, #FF0092 to #6200E1, #C04848 to #480048. It replaces "Pick a path to change how it moves."
2. Changing Width or Height SHALL resize the scene (16 to 4096 px). Paths and objects keep their scene positions; the canvas fits again.
3. A swatch SHALL set the background. Gradients SHALL be drawn by the render code, so the preview and the export match.
4. Each change SHALL be one undo step.

### Requirement 7b: Custom colour picker (James, 2026-11-25; Figma "Color picker" 256:5707, example 256:5780)
**User story:** As a user, I want any colour, not only the presets.

1. IN every colour row (Scene card, Shape card, Text card) THE last swatch SHALL be "Custom colour": a rainbow swatch with a small + badge, in place of Violet, the same size as the other swatches (36 x 36, Figma updated 2026-11-25).
2. WHEN the user clicks it, THE SYSTEM SHALL open the "Color picker" popover beside the card (Figma 256:5780): a saturation and brightness square, a hue slider, a preview square with a hex input, and a row of up to 5 recent colours.
3. Picking or typing a colour SHALL update the object or the scene background live; the whole pick is one undo step, made when the picker closes. Escape or a click outside closes it.
4. Keyboard: the square and the hue slider move with the arrow keys (Shift for bigger steps); the hex input accepts 3 or 6 digits, with or without "#"; anything else is ignored and the last good colour stays.
5. WHEN a custom colour is in use, THE Custom swatch SHALL show the white selected ring, like the preset swatches.
6. Recent colours SHALL be kept per project (newest first, no repeats, at most 5) and saved with autosave.

### Requirement 8: Scenes like slides (James, 2026-11-24)
**User story:** As a user, I want several short videos in one project.

1. (Changed 2026-11-26, James; Figma 324:6125) ALL scenes SHALL sit next to each other on the canvas, left to right, tops lined up, with a gap between them, each with its name above its top-left corner, like Figma frames. ONE scene is active: it has a 1 px #8B6CF0 outline and its name in white; the others have their name in grey. Clicking anywhere on another scene makes it active, and the left and right panels then show that scene. Drawing, editing and Play happen in the active scene only; the others show a still picture with no lines. Fit fits all scenes; pan and zoom as before. Double-click a scene's name to rename it. There are no scene tabs.
1b. A time readout "● 00:03 / 00:08" SHALL sit above the active scene's top-right corner, on its name's line (Figma 317:9603): where playback is (white, Semi Bold; it counts up while playing and stays where it stopped), then the scene's full length (grey), set by its longest path including speed, feel and pauses and updated as soon as they change. mm:ss, Inter 13, tabular numbers. The small #8B6CF0 dot shows only while playing. Never in an export.
2. "Create new scene" SHALL open the New scene window (Figma 05, 90:1120, final 2026-11-26): format tabs (Reel 9:16, Post 4:5, Wide 16:9, + Custom size), under them a line that changes with the size ("Best for YouTube and websites · 1920 x 1080"), the templates as the start screen's square tiles at the picked size, 4 per row (136 wide), a preview of the chosen template with its name, a line about it and its size, the Scene name ("Scene 2"), Cancel and Create scene. The right panel stretches to the full window height.
3. "Create scene" SHALL make the scene, put it to the right of the last scene, make it active and move the view to show it (Fit).
4. (Replaced 2026-11-26 by R8.1: scenes are switched by clicking them on the canvas; the scene tabs are gone.)
5. EACH scene SHALL keep its own selection-free state; switching scenes clears the selection and the sub-tool; the view stays where it is, so no scene moves on screen.
6. Undo and redo SHALL work in the current scene only: each scene has its own history (James, 2026-11-25).
7. Export SHALL export the scenes ticked in the Export popover (R17).

### Requirement 9: Export window (Figma 09, 09b, 09c)
**User story:** As Mary, I want an MP4 to post.

1. Export SHALL open the window "Export <scene name>" with Format (MP4 video, GIF), Size (the scene's size, read only, "Reel 9:16, from Scene panel"), Frame rate (30, 60 fps), Quality (Standard, High) with the expected file size ("About 4 MB"), Cancel and "Export MP4" or "Export GIF".
2. WHEN the browser cannot make an MP4 (`detectExport`), THE SYSTEM SHALL pick GIF and say "MP4 needs Chrome, Edge or Safari. You can export a GIF instead." (`tech.md`).
3. WHILE rendering, THE SYSTEM SHALL show the bubbling green cauldron (Figma 09b), "Rendering frame n of total", the percentage, a progress bar, the line "MP4 · 1080 × 1920 · 30 fps · about N seconds left. Keep this tab open." and "Cancel export". Cancel stops at once and nothing is saved.
4. WHEN done, THE SYSTEM SHALL show "Your MP4 is ready" (or GIF), "Export again" and "Download MP4". The file name comes from `exportFileName`.
5. THE export SHALL draw every frame with the same render function as the preview at 1/fps steps (Spec 1); hidden paths are left out (Spec 2); no path lines, points, boxes or other editing marks.
6. THE window SHALL close with the x or Escape, trap keyboard focus while open, and give focus back to Export when it closes.
7. Reduced motion: the cauldron does not bubble; the progress still shows.

### Requirement 11: Autosave (James, 2026-11-25)
**User story:** As a user, I want my work kept if the page reloads.

1. THE SYSTEM SHALL save the project (every scene, its paths, objects and settings, and the pictures) in the browser's own storage as the user works, at most a second after a change.
2. WHEN the page loads, THE SYSTEM SHALL show the start screen. If a project is saved, "Pick up where you left off" (R1.6) shows it, and Continue opens the editor with it, on the scene that was on the canvas (changed 2026-11-26 with the v8 start screen; it used to open the editor straight away). Each save records when it was made.
3. Pictures SHALL be stored as files in the browser (IndexedDB), never sent anywhere.
4. Starting a new project from the start screen SHALL replace the saved one. THE start screen SHALL be reached with the Draw Motion logo in the editor (James, 2026-11-26; Figma 314:5615, hover 314:7530): a grey #565252 tab on top of the left panel (240 wide, corners 20 on top and 18 below), its 50 px top row holding the ghost mark and "DrawMotion" (Raleway Bold 15, white, 4 apart) 20 from the left, with the dark left panel under it as before. A click goes straight back to the start screen, with no "are you sure": any waiting save is written first, and "Pick up where you left off" (R1.6) brings the work back. Hover or keyboard focus shows the tooltip "Back to start screen" to the right of the logo; the button has that spoken name and a focus ring.
5. IF storage is not available or full, THEN THE SYSTEM SHALL keep working and show a toast once: "Your work can't be saved in this browser".
6. Undo history, selection and zoom are not saved.
7. Whether "More options" in the Path panel is open SHALL be saved with the project (R13.2).

### Requirement 10: Everything else
1. EVERY action SHALL be one undo step, except selection, tool, scene switching and the windows, which are not in undo.
2. EVERY new control SHALL have a name, a visible keyboard focus ring and a click area of at least 24 x 24 px (WCAG 2.2 AA), 44 px for main buttons (James, 2026-11-25); text uses plain words (no "keyframe", "easing", "Bézier", "layer").
3. THE pause point popover's "Each object" view SHALL list the objects of the path once objects can be added (it already does; a new path has none).
4. NO picture or data leaves the browser.

### Requirement 12: Simpler paths and pause points (James, 2026-11-25, done before task 5)
1. A selected path SHALL show only its box: move, resize and rotate. No points, no handles, no Add point or Remove point, no Alt-click, no Delete key for points (Delete now removes the whole selection, R16.1). Screen 07 is parked.
2. (Replaced 2026-11-25 by R13.9: there is no sub-tool bar any more; "Add a pause" is in the Path panel.)
2b. (James, 2026-11-26) While editing, the path line SHALL be 2 px wide, and every path line and its pause markers SHALL be drawn after all the objects, so a big picture never covers a pause marker and a click on a marker always picks the marker. No outline on the line and no wider click area. The video export and the template previews draw no line and the objects as before.
3. WHEN the pointer is over a pause marker (or it has keyboard focus), THE SYSTEM SHALL show a round x badge at its top right (Figma 260:5790, Hover); clicking the x SHALL remove that pause point as one undo step. Clicking a marker SHALL only select it. The Pause point card has no x.
4. A selected marker SHALL be filled #1E1B4B with no ring (260:5790, Selected and Selected + hover).
5. THE seconds in the Pause point stepper SHALL be a typeable field (Figma 137:2589): decimals allowed, 0 = passes, at most 600; Enter or leaving the field applies it as one undo step; - and + still step by 0.5.
6. THE Move and Freehand rows SHALL be full width in every state (Figma 25:1186), so a click anywhere on the row picks the tool.

### Requirement 13: One panel about one thing (James, 2026-11-25; Figma page "Right panel — simplification proposal (25 Nov)" 262:598, notes 262:8395)
1. WITH a path selected, THE right column SHALL show ONE "Path" panel (Figma 262:2171, 262:3967) in place of the Path, Feel and Motion Panel cards. Header: the path's name only ("Path 2"); there is no "3 objects · plays for 6 s" line (James, 2026-11-25: the Objects grid shows what is on the path). Visible: Objects (add tiles and object tiles), Feel (four tiles), Speed (slider).
2. Under a divider, a closed "More options" row ("Spacing, smoothness, direction, loop", chevron) SHALL open to Spacing, Smoothness, Direction (Forward / Backward), Loop and Back and forth, and "Show line while editing" with no helper line under it (James, 2026-11-25: the label already says it) (Figma 262:4060). Open or closed is kept for the whole project (all scenes) and saved with it; it is not an undo step.
3. Pause point (Figma "Pause popover — one step (25 Nov)" 276:2511): there is no Pause card in the right panel. Clicking a marker SHALL select it and open a small popover under it, with a pointer up to the marker, in ONE step: "Pause here" with every object of the path already listed. There is no "Different time for each object ›" row, no second view and no back arrow. The panel stays on the path.
4. THE top row "All objects" SHALL set the same time for every object (their own times go). When the objects have different times it shows "–" (no unit); typing a number there gives everyone that time; − and + step from the pause point's own time. Below a divider, one row per object (picture, name, small typeable stepper, 0-600 with decimals; 0 s = it passes). Changing one row changes only that object. There is no "Use the same time for all". A path with one object, or none, shows just the single stepper. With more than 5 objects the list scrolls inside the popover. The rows only set times: clicking one does not open the object's card. Escape or a press outside closes the popover; each change is one undo step.
5. Object selected (Figma 262:6603, 269:2547): its own card (Image, Shape or Text), and above it, 8 px apart, a separate "‹ Path 2" button (#1C1917, 12 px corners, 10/12 px padding, 14 px semibold) with nothing else in it. It goes back to the path (Requirement 4.7).
6. Nothing selected: the Scene card, unchanged (Requirement 7).
7. (Replaced by R13.9: the sub-tool bar and its "Click a point on the path to pause there" tooltip are gone.)
. "Add a pause" (James, 2026-11-25; Figma 278:6218, pause mode 278:8060, "Notes — Add a pause"): under Speed in the Path panel, a full-width button (296 x 40, 10 px corners, #404040, the pause icon and white Inter Semi Bold 14 "Add a pause"). Clicking it turns pause mode on: the button turns brand purple #6B3FD8 and reads "Pick a spot on the path"; a faded (55%) pause marker follows the pointer along the path, with the dark hint "Click where the objects should stop for a moment · Esc to cancel" above it. Clicking the path adds the pause there, opens its popover and turns pause mode off. Escape or clicking the button again cancels. Existing pauses stay as markers (hover x to remove); there is no list of pauses in the panel. A hidden path cannot get a pause.

### Requirement 14: Selection box and object names (James, 2026-11-25)
1. THE selection box of a path, an object or a group SHALL be (James, 2026-11-27; was Figma 03's 1.5 px line and 7 x 7 handles 8 px outside) a rectangle with a 1 px black (#000000) line and square corners (radius 0) that hugs what it selects: its edges sit exactly on the path's or object's own bounds, with no gap on any side. Four square 3 x 3 black corner handles sit centred exactly on its corners. Only the look changed: the areas you can grab, resize and rotate keep their old size (resize: 8 px round each corner handle; grab: up to 8 px outside the box; stretch: the edge zones where they were, 8 px out with 8 px of slack either side; rotate: the ring just outside the old corners), so the tiny handles stay easy to hit. Where a handle sits on an object (a flat line's ends), a press on the handle resizes the path; the rest of the object still selects it. The box is an editing mark only and never appears in an export. ALL FOUR corners behave the same, on paths and objects: on a handle the resize cursor shows and a drag scales it, the opposite corner staying fixed (a path's objects scale with it); just outside any corner the rotate cursor shows and a drag rotates it. A path's box can also be stretched from its sides (James, 2026-11-25): on the left or right edge line the left-right resize cursor shows and a drag makes the path wider or narrower; on the top or bottom edge line the up-down cursor shows and a drag makes it taller or shorter; the opposite edge stays fixed. There are no extra handles: the whole edge line is the target, with 8 px of slack either side (the path's own line under the pointer comes first). Only the path stretches: its objects keep their own size and shape. Objects' own boxes keep corner-only scaling, so pictures never get squashed. Each drag is one undo step.
2. EVERY object SHALL be named automatically: a picture by its file name, cleaned up ("sneaker-orange.png" becomes "Sneaker orange"; replacing the picture renames it); a shape by its type, numbered ("Star", then "Star 2"); a text by its own words.
3. A long name SHALL be cut short with "..." on one line. No tooltip shows the full name (screen readers still hear it).
4. Double-clicking a path's name (Paths list, R15.4) or an object's name SHALL rename it (James, 2026-11-25). The object's name shows in the title of its card (task 8 and 9); Enter or leaving the field keeps it, Escape cancels, an empty name goes back to the automatic name. One undo step.
5. Path lines SHALL have no start or end dots (no hollow ring at the start, no filled dot at the end) anywhere they are drawn, and are 2.1 px on screen (30% thinner than 3 px) in every state.

### Requirement 15: The simpler left panel (James, 2026-11-25; Figma "Left panel — simplified, dark (25 Nov)" 271:2516, AFTER 271:2605, empty 273:5764)
1. THE left panel SHALL have no "Tools" heading. Move and "Draw a path" (was Freehand) are full-width rows with their key on the right (V, P); the active one is primary purple #6B3FD8. Pressing V or P picks the tool (not while typing or with Cmd or Ctrl).
2. "Preset paths" (James, 2026-11-25; Figma "AFTER" 275:21401) SHALL sit between two lines, with four tiles in this order: Line, Arc, Circle, Spiral (Square and Star are gone). Each tile is 45 x 45, #EFE9E1, 10 px corners, with its name 6 px under it (Inter Medium 11, #A8A29E) and the full name in a tooltip on hover or keyboard focus ("Line path", "Arc path", "Circle path", "Spiral path"). Line and Arc icons are dark 2.75 px strokes with round ends (a straight diagonal; one smooth hump). A click adds that path in the middle of the scene, already selected, so the Path panel shows at once: Line goes left to right; Arc is one smooth up-and-down hump, as flat as its icon.
3. "Motion Stack" SHALL become "Paths" (no count). Each row: the drag dots, a 44 x 32 picture of the line in a rounded box, the name ("Path 1"...), the eye. No list of objects. Long names end with "..." on one line, no hover pop-up.
4. Double-clicking the name (or F2) SHALL rename the path: Enter or leaving the field keeps it, Escape cancels, an empty name goes back to "Path n". One undo step. The Path panel shows the same name.
5. THE drag dots and the eye SHALL show only on hover or keyboard focus. The panel: padding 12/12/6/12, 14 px between parts, corners 20 on top and 16 below; the Paths list is 230 wide (7 px into the padding each side); a row is 48 high with 6 and 10 px sides, 4 px after the dots and 8 px between picture, name and eye; only the selected row has a line. A hidden path stays faded (picture 40%, name 50%) with its closed eye always showing. The selected row has a purple tint and a 1.5 px #8B6CF0 outline.
6. With no paths yet, THE list SHALL show the ghost sticker card: "No paths yet" and "Pick “Draw a path”, then drag across the scene. Your paths will show up here." It matches Figma 273:5764: a wrapper with 32 px top padding (the sticker stays inside the panel), a 216 px card with 10 px corners on the gradient picture, padding 8 top and 4 elsewhere, 8 px gap; the title Inter Bold 14/18 black with 88 px left padding; the text box #EFE9E1, 8 px corners, padding 16/8, Inter Medium 14/16, centred; the 82 x 82 sticker at x 10, y -33.

### Requirement 16: Delete with the keyboard and several paths at once (James, 2026-11-25)
1. Delete or Backspace SHALL remove what is selected: a pause marker, or the selected path(s) together with every object riding on them (a selected object once objects can be selected, task 5). Not while typing in a field (renaming, text, seconds). One undo step brings it all back. This replaces R12.1's "no Delete key".
2. With the Move tool, dragging on an empty part of the scene SHALL draw a selection rectangle (thin black outline, light grey fill); every visible path whose line it touches is selected. Shift adds to the selection.
3. Shift-click on a path (its line or an object on the canvas, or its row in the Paths list) SHALL add it to or take it out of the selection. Cmd/Ctrl+A SHALL select every visible path of the scene. Escape or a click on empty space SHALL clear it.
4. With two or more paths selected, ONE black box (not turned) SHALL surround them all, with the same square handles. Move, resize from any corner, stretch from the sides and rotate act on the whole group, each path's objects going along (resize scales them; stretch does not). Arrow keys on the focused box move the group.
5. THE Paths list SHALL give every selected row the purple tint. THE right panel SHALL show a card "N paths selected" with a "Delete" button.
6. Each group move, resize, stretch, rotate or delete SHALL be one undo step. Selection is never an undo step; undo keeps a group selected.

### Requirement 17: Top bar and Export popover (James, 2026-11-25; Figma 287:2913, 287:4720, popover 287:6527, "Notes — Top bar" 287:6550)
1. THE top bar SHALL read Undo, Redo, a thin line (1 x 24, white at 15%), then Export (Figma "Top bar (new)" 287:4718: 10/8 padding, 16 px gaps). No "Scenes to export" picker. It stays centred on the canvas.
2. Export SHALL open a popover 8 px under the bar, centred on it and on the scene: 300 wide, #1C1917, 16 px corners, 16 px padding, 20 px gaps, soft shadow. Inside: "Export video" (Inter Bold 16); an "All" row with the purple #6B3FD8 tick box; a thin line; one row per scene ("Scene 1 · Intro", just "Scene 1" when it has no name of its own), all ticked when it opens; then the full-width Export button.
3. THE button SHALL say what will happen ("Export 3 scenes", "Export 1 scene") and be off when nothing is ticked. "All" ticks or unticks every scene and shows ticked only when all are.
4. THE button SHALL start the export with the ticked scenes, in scene order, and close the popover. Until the Export window exists (task 16) it shows the hint "Export is coming soon". Escape, a press outside or a second click on Export closes it; Escape there does not unselect anything.
5. Undo and Redo SHALL show tooltips with their shortcuts ("Undo (Cmd+Z)", "Redo (Shift+Cmd+Z)"; Ctrl off a Mac) on hover or keyboard focus, and look greyed out (icon at 35%) when there is nothing to undo or redo.

## Answers from James (2026-11-25)
1. Shape and Text cards: built from Figma 252:1277 and 252:1420.
2. Undo per scene.
3. Keep Direction and the switch; the switch is renamed "Back and forth".
4. Face Direction per object.
5. Gradients read from Figma 01 (listed in Requirement 7).
Also added: autosave (Requirement 11).
