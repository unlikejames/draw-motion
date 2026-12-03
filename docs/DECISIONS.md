# Decisions

## 2026-11-22 Start screen: a template opens when you click it
- Options: (A) select a template, then press Start. (B) click a template and it opens straight away; hovering plays its motion. The format (Reel / Post / Wide / Custom) is a small switch above the grid.
- Choice: B.
- Why: one step fewer. It is how Canva, Higgsfield and Descript do it.

## 2026-11-22 New scene window: a gallery and a detail panel
- Options: (A) one row of small template cards. (B) a 3-column template gallery on the left and a detail panel on the right (big looping preview, size, length, scene name, Create).
- Choice: B.
- Why: the old previews were cramped.
- To do: make 1:1 and 16:9 preview art for each template.

## 2026-11-22 MP4 export runs in the browser
- Options: (A) AWS Lambda + FFmpeg. (B) Shotstack. (C) Remotion. (D) the browser itself: WebCodecs and mp4-muxer, with GIF as the fallback.
- Choice: D.
- Why: it is free, needs no server, and fits the deadline.

## 2026-11-23 Spacing: head start, not delay
- Options: (A) delay: objects start bunched at the path start and leave one by one. (B) head start: each object has its own clock and runs ahead of object 0 by i x (spacing / 100) x moving time.
- Choice: B.
- Why: with B the objects are spread out like a train from the first frame, which is the look the Spacing slider must keep. Own clocks also let each object stop at pause points when it reaches them. With loop this repeats each lap; without loop, objects wait at the end.

## 2026-11-23 Smoothness: fixed internal steps
- Options: (A) filter per frame with the frame dt. (B) filter in fixed 1/120 s steps from the lap start.
- Choice: B.
- Why: the smoothed value at time t is the same in preview (variable frame rate) and export (fixed step).

## 2026-11-23 Bounce stays within 0-1; feel runs per stretch
- Options: (A) Bounce overshoots and the path lookup clamps. (B) Bounce is a landing ball within 0-1. For feels with pauses: (C) one feel over the whole trip. (D) one feel per stretch between stops.
- Choice: B and D.
- Why: clamping removes the bounce at the end. A whole-trip feel would not stop exactly at each pause point.

## 2026-11-23 Export at real pixel size
- Options: (A) export the preview size. (B) render each frame at the format's real size (1080x1920, 1080x1080, 1920x1080).
- Choice: B.
- Why: sharp video; the preview is only scaled down.

## 2026-11-23 Export uses PoseCache
- Options: (A) uncached smoothing per frame. (B) one PoseCache advancing frame by frame.
- Choice: B.
- Why: A costs frames x steps and is slow for long 60 fps ping-pong exports on older Macs. B gives the same values faster.

## 2026-11-23 Explicit-any check via ESLint
- Options: (A) grep for "any" in a test. (B) ESLint rule no-explicit-any with typescript-eslint.
- Choice: B (`npm run lint`).
- Why: it understands code, so it does not trip on the word "any" in comments or text.

## 2026-11-23 Smoothness 1 is capped inside the filter
- Options: (A) use smoothness as given, so 1 gives alpha 0 and the object never moves. (B) treat 1 as 0.99 inside the filter.
- Choice: B. The slider still runs 0-1.
- Why: a frozen object is never wanted. At 0.99 the object trails by about 1.6 s.

## 2026-11-23 Per-object pauses with overrides (James)
- Options: (A) one pause for all objects only. (B) a pause point stops everyone by default and may carry per-object overrides (does not stop, or own seconds). (C) a separate pause list per object.
- Choice: B.
- Why: objects share one path and still need their own pause (for example the star flies past while the photo holds). Overrides keep one pause list, one marker on the path and one card in the panel. Objects that hold at the same point may stack; nothing moves them apart.
- Not covered: a different speed or feel per object. The tool for that is a duplicated path.
- Effect: lap time is worked out per object (moving time plus its own pauses). Export length uses the longest object lap.

## 2026-11-23 Path visibility eye toggle in the Motion Stack (Spec 2)
- Options: (A) no way to hide a path line. (B) an eye toggle on each Motion Stack row: Path = Visible or Hidden. Hidden = eye-slash icon, faded row preview.
- Choice: B, from the Figma design. It is built in the editor UI spec (Spec 2), not in the motion engine spec.
- Why: with several paths the lines crowd the canvas. Hiding a line must not change the motion or the exported video, which never draws path lines.
- Assumed (not in the note, change if wrong): the toggle is a view setting only and is not part of the motion; "Pressed" is the toggle's pressed state and uses the accent pressed border #4F46E5; the toggle is per path.

## 2026-11-23 Hidden path icon and fade (James)
- Options: (A) eye-slash icon with a faded row preview. (B) outline "eye-closed" icon, and the hidden path's line fades to 15% opacity in the row preview.
- Choice: B.
- Why: James's updated design. `design.md` and `product.md` item 13 now say so. `tech.md` also now mentions pause overrides, which were missing since task 24.

## 2026-11-23 Kiro hooks: format and kind of action
- Options: (A) the old `.kiro.hook` files (when/then). (B) the Kiro IDE 1.0 and CLI v3 schema: `.kiro/hooks/*.json`, `version: "v1"`, triggers `PostFileSave`, `PostFileCreate`, `PostFileDelete`. For manual workflows: (C) a legacy userTriggered hook, or (D) a manual steering file run as a slash command.
- Choice: B for the six file-event hooks, D for the two manual ones (release-check, end-of-day).
- Why: Kiro's docs say the v1 schema has no manual trigger and recommend a manual steering file for on-demand work. Kiro-run hooks use agent prompts, because every job needs judgement (explain which property broke, write a log line). They stay short and the matchers are tight, so each fires on a handful of files.
- Matchers avoid regex look-ahead so they work in any regex engine. Test files are left out of the two UI hooks by requiring a file name with no second dot.

## 2026-11-23 CLI agent hooks: scripts, not prompts
- Options: (A) agent-prompt hooks in the custom agent. (B) command hooks that run small scripts. Kiro CLI agent hooks run shell commands, and an `agent` action has no slot there.
- Choice: B. The scripts live in `scripts/kiro-hooks/`, the logic is in a tested `lib.mjs`, and the agent file only points at them.
- Why: zero tokens per firing, the same answer every time, and the logic is covered by tests (20 new). postToolUse uses matcher `*` and the script ignores everything except write tools on src/engine, src/render and src/export, so it works whatever the tool is called in kiro-cli or Crew. Each firing appends a line to `kiro-hook-runs.log` (git-ignored), so firing can be proved.
- Kept: the 6 IDE hooks for people who open the repo in the Kiro IDE.
- Limit found: a project agent's hooks only run in Crew after the owner presses "Turn on" for the folder, and a project agent cannot be spawned as a subagent from this folder (allowed roots are ~/workspace and similar). So firing has to be confirmed in a chat the owner switches to the agent.

## 2026-11-23 Figma MCP: project file blocked
- Plan: remote server `figma` at https://mcp.figma.com/mcp in the project's `.kiro/settings/mcp.json` (no tokens).
- What happened: writing that file was refused by a permission rule (kiro-scope: MCP settings are not writable by the agent). I did not look for another way to write it.
- Next step for James: create the file himself with the content in BUILD_LOG, then sign in when asked.

## 2026-11-23 User-level agent copy: made by a script James runs
- Options: (A) the agent writes `~/.kiro/agents/draw-motion-dev.json` (refused: protected config path). (B) James copies the file by hand and edits the paths. (C) a script in the project builds the user-level copy from the project copy, and James runs it.
- Choice: C.
- Why: no hand-editing of absolute paths, the copy can be rebuilt whenever the project copy changes, `--check` shows drift, and the script refuses literal secrets. The user-level copy is generated, so the project copy stays the only source.

## 2026-11-23 Spec 2 (editor-ui): scope and defaults
- Right panel: the Feel card is included (MVP item 6, Figma frame 08) although the request listed only Path, Pause point and Motion. While a pause point is selected the Pause card replaces the Feel card, as in Figma frame 11.
- Path visibility is view state (not in undo), as confirmed earlier. The hidden line and its pause markers are both skipped on the canvas.
- Path, Image and Shape tiles are shown but disabled ("Coming soon"); Spacing is wired. Export, scene picker and Create new scene are shown and disabled.
- Test tooling: jsdom and Testing Library added as local dev dependencies for component tests (options: more string-render tests only, or a real DOM; chose the DOM because clicks and focus need it).
- Sample data: the dev scene plus two small sample paths, so the Motion Stack and eye toggle can be seen. Pause card gets a "Let <name> pass / Make <name> stop" button because Figma shows no way to switch an object between stop and pass.
- Open for James: pause marker colour and label, path colour, row colours, danger red, ghost trail (design.md section 9).

## 2026-11-23 Spec 2 (editor-ui): decisions by James
- Pause marker and path line: primary indigo #6366F1 (options: Figma's purple, orange, indigo; chose indigo so markers and lines match the primary colour).
- Canvas: no pause text label at all. Marker alone; details in the Pause card.
- Removing a pause point: "x" button at the top right of the Pause card header (Figma frame 11, node 137:598), and clicking the selected marker again. No position text, no footer Remove link.
- Stop vs pass: no toggle. Each object has its own seconds; 0 means it passes (chip hidden, row faded); default is the point's seconds. Stored as `{stops:false}` for 0, so the engine rule is unchanged.
- Feels: Float removed (too close to Glide). Three feels: Glide, Bounce, Zip. Changed in engine, types, tests, dev page, steering (product, design, tech) and both specs.
- Accepted defaults: row colours from the screens, danger red from Figma, no ghost trail, Feel card included, per-path hidden option in render, jsdom + Testing Library as local dev deps, Export / scene picker / Create new scene disabled.

## 2026-11-23 Spec 2 Task 6: guide size on screen
- Options: guide sizes in scene units (thin and tiny on a scaled-down Reel preview), or in screen pixels (divide by the preview scale).
- Choice: screen pixels (3px line, 6px start and end marks, 13px pause marker).
- Why: the path line and markers look the same at any preview size, and match the Figma look. Export draws no guide, so it is unchanged.

## 2026-11-23 Fourth feel: Steady
- Options: keep three feels (Glide, Bounce, Zip), or add a linear feel.
- Choice (James): add "Steady", constant speed the whole way, no easing. Feels are now Glide, Bounce, Zip, Steady. Float stays removed.
- Engine: `steady(q) = q` (clamped to 0-1), so it maps q to q exactly. It runs on each moving stretch like the other feels, so objects still stop exactly at pause points. A property test checks straight-line progress between stops and exact holds.
- Changed: engine, types, tests, dev page, steering (product, design, tech), both specs.

## 2026-11-23 Feel card: compact design from Figma
- Source: screen 08, node 88:2375 (saved as docs/figma/08-feel-card-compact.png).
- Choice (James): title "Feel" only, no subtitle; one row of four small tiles (curve above the name); no description text. 
- Consequence: the plain-words descriptions move into tooltips and `aria-describedby`, so screen readers still get them. This replaces my earlier 2 x 2 grid with the third tile spanning the row.

## 2026-11-23 Spec 2 Task 9: Space key and disabled buttons
- Space plays or pauses only when no button, switch, slider or text field has focus (those use Space themselves). Options: grab Space everywhere (double action on a focused button), or leave it to controls. Chose the second.
- Export, the scene picker and Create new scene use `aria-disabled` with a "Coming soon" tooltip instead of `disabled`, so keyboard users can still reach them and hear why.
- Buttons are 44px, the Figma buttons are 40px: the design rules ask for a 44px target.

## 2026-11-23 Spec 2 Task 14: Pause point card follows the updated Figma (no quick picks)
- Options: keep the quick picks (0.5s to 3s) from the earlier design and the first brief, or follow the updated Figma node 137:2578 (stepper only, shown as a number with "sec").
- Choice: follow the updated Figma. The stepper steps by 0.5 from 0 to 10, so every value is still reachable. Quick picks are cheap to add back if you want them.
- Also: the stepper has no "for <name>" text on screen; the selected row shows who it edits, and screen readers hear "Seconds for <name>". Steering design.md and the spec were updated.

## 2026-11-23 Spec 2: hiding a layer hides the whole layer
- Before: hiding only removed the path line; the objects kept moving. Now (James): a hidden layer is hidden completely on the canvas (path line, start and end marks, pause markers and the objects on that path) and is left out of the exported video, until it is shown again.
- Where the rule lives: `withoutHidden(scene, hiddenPathIds)` in `src/render/scene.ts`; `renderScene` uses it, and the export (Specs 3 and 4) must call it with the editor's hidden set. Hidden stays view state (not in undo).
- Motion Stack row: a hidden row keeps its normal colour; only the little drawing goes to 15% and the eye-closed icon shows. This replaces the lighter hidden-row colour I took from Figma frame 11.
- The property test now says: a hidden layer draws nothing at all (the picture equals the picture of the scene without it).
- Open: lap time. A hidden path that is the longest one still counts toward the export length in `planExport` until Spec 3 calls `withoutHidden` first. Noted for Spec 3.

## 2026-11-23 Spec 2: no outlines on Motion Stack rows
- Before: a pressed eye had an indigo ring. Now (James): remove it and every other outline or border on rows and their buttons. The only outline is the 2px indigo border on the selected row. Keyboard focus is still visible, with `:focus-visible` (no ring on a mouse click).

## 2026-11-23 Spec 2: Undo and Redo button colours from Figma 182:17929
- Default #EFE9E1, hover #A7A19D, pressed #857F7B, black icons, 12px corners, 40 x 40. A disabled button keeps the default colour; only its icon fades to 35%, and it has no hover or pressed colour.

## 2026-11-23 Spec 2: the "Feel: ..." badge is removed from the canvas
- Options: keep the small badge from Figma frame 08, or remove it.
- Choice (James): remove it. The Feel card already shows the feel, and the canvas stays clean. Requirement 7.7 now says no badge. The Figma chip (88:2523) is not built. `src/editor/canvas/FeelBadge.tsx` is no longer used; it is left in place until James agrees to delete it.

## 2026-11-23 Spec 2: layer order, zoom and pan, Show line, drawing fade (new tasks 19 to 21)
- Layer order (task 19): the order of paths in the Motion Stack is the layer order. The top row draws on top, on the canvas and in the export. The render now draws the last path first, each path's line and markers and then its objects.
- Zoom and pan (task 20): only the scene and the grid positions scale; panels, dots, line widths, marks, markers, click targets and outlines keep their screen size. Zoom 10% to 800%, starting at fit. View state, not in undo.
- Show line (task 21a): per path switch in the Path card header, on by default, stored with the path (`showLine`, the engine ignores it). It hides only the line, marks and pause markers on the canvas; objects keep moving. It is not the Motion Stack eye, which hides the whole layer and leaves it out of the export. Options considered: store it as view state like the eye (not saved with the path), or with the path. James asked for "stored with the path", so it is in the document and undoable.
- Drawing fade (task 21b): other paths' guides drop to 20% while a new path is drawn. Built now as a render option `focusPathId`, not wired to any button. Spec 3 sets and clears it (note in docs/SPEC3_NOTES.md).

## 2026-11-23 Spec 2: Path card order from Figma 36:1627
- The "Image" and "Shape" add tiles come first in the tray (top left, in that order), then the objects in train order. The header is "Path" with "Show line" and its switch on the right. Tests changed to match.

## 2026-11-23 Spec 2: top bar divider
- The divider takes no width (as in Figma), so the bar's 22px gap is the same on both sides of it. Measured in the browser at 1440 x 1024: Undo and Redo end at 99, the divider is at 121 and the Export group starts at 143 (relative to the bar's left edge), and the divider is vertically centred.

## 2026-11-23 Spec 2 task 20: zoom and pan
- Scale is the real size of the scene: 100% is one scene pixel per screen pixel, so "fit" reads about 34% for a 1920 x 1080 scene. The range is 10% to 800% (James). Options: show the zoom relative to fit (fit = 100%), or the real size. Chose the real size, like Figma and Canva.
- The workspace fills the window and the scene goes under the panels when zoomed (panels stay on top). The view (scale and position) is view state: not in undo and never in the export.
- Space: hold for the hand tool and drag to pan; a tap (no drag) still plays or pauses, so the earlier Space shortcut keeps working.
- The 1.25 step for Cmd + plus and minus, and the wheel speed, are my defaults. Easy to change in `view.ts`.
- Dot grid: only the spacing and the positions zoom and move; the dot stays 2px.

## 2026-11-24 Spec 2 task 22: replace overlay only on pictures
- Options: (A) show the overlay on every added tile, and for a shape or a word let "replace" open a colour or text editor. (B) show it only on picture tiles.
- Choice: B. Replacing a picture is a file swap. A shape or a word has no picture, and its colour or text will be edited in the object's own card (not built yet), so an overlay there would open nothing.
- Details: the overlay shows on hover and on keyboard focus. The chosen picture is decoded in the browser (`createImageBitmap`) and shown through a local `blob:` address; nothing is uploaded. The object keeps its id, path, place and size. If the new picture has another shape the size stays as it was (the settings are kept), so it may look squeezed until the object card exists. A file that is not a picture changes nothing and says so (screen readers hear it).

## 2026-11-24 Spec 2 task 23: clip the preview to the scene
- Options: (A) clip in the canvas drawing code with the scene rectangle. (B) give the scene its own small canvas of exactly the scene size, so the canvas edge clips. (C) draw the grey workspace on top of the spill.
- Choice: A. One clip rectangle in `renderScene`, set in scene units, so it follows zoom and pan with no extra canvas. B would bring back one canvas per scene and a second drawing step. C would hide the spill but also hide anything grey that belongs in the scene.
- The export is not touched: its canvas is the scene rectangle at scale 1 from the corner, so the same clip changes nothing there.

## 2026-11-24 Night sky and shooting stars
- Gaps: "wait 7 s, next star, wait 5 s" is measured from one star's start to the next star's start (0, 7, 12, 19, 24 s...), so the rhythm is exact whatever the flight length. The other reading (wait after the flight ends) adds 0.8 s to each gap.
- Tail: the exported star is one picture (head and tail together). Instead of drawing a second tail by hand, the tail is revealed from the head backwards over the first third of the flight, then the whole star fades out.
- Strength: the Figma picture is at 25% opacity as a still. While it moves it is at full strength (the picture's own head 90%, tail 70%).
- Open sky: before each star the page asks the editor for the boxes of the panels, the top bar, the wooden bar and the scene (with its label, at the current zoom and pan). A start point is picked at random so the whole flight (head, tail and an 8px margin) is clear of all of them and inside the 280px sky. If none fits in 40 tries, that star is skipped and the rhythm goes on.
- Cost: one image element animated by the browser (transform, clip and opacity). No frame loop in the page code, so the canvas is not slowed. It waits while the tab is hidden and does not run at all for reduced motion.
- Sky width: the picture stretches to the window width (the exported file says so); at 1440 it is exactly the Figma size.


## 2026-11-24 Shooting star: 35 degrees from the top edge, shorter flight
- Options: (a) keep 320px travel and a single bounding box for the clear-sky check; (b) keep 320px but check the star's real diagonal; (c) check the diagonal and shorten travel to 240px.
- Choice: (c). With the 1440 layout, (a) leaves no open start at all, and (b) leaves one narrow gap on the right (about 45px). At 240px there are two gaps (about x 440-504 and 1060-1104). Start points are found by checking every 4px along the top edge and picking one open place at random.
- Why: the Figma note gives the angle (35) and "open sky only", not the distance. A shorter flight is the only way to give the start point real variety. Easy to change: `TRAVEL_PX` in `shootingStar.ts`.
- Stars that cannot find an open place are skipped and the 7 s / 5 s rhythm goes on, as before.

## 2026-11-24 Spec 3: no tool shortcuts, plain new paths, no floating toolbar
- Tool keys (V, F, P): James chose none for now; he hid the P badge in Figma 137:2574. Keys inside a drawing (Enter, Escape, Delete, arrows) stay.
- New paths start plain, with no object. Objects are added from the Path card later.
- Floating toolbar of Figma 07: dropped (James hid it in Figma). The Pen works like a typical pen tool: Alt-click switches corner and smooth, Alt-drag on a handle breaks the pair, clicking the first point closes, Esc or Enter finishes, Delete removes a point. Add and Remove point are in the sub-tool bar. Trail is out of scope; Text and Direction are planned for Spec 4.

## 2026-11-24 Spec 3 simplified: no Pen, no Convert step
- Options: keep a Pen tool and a separate Convert step (Figma 06, 10, 10b), or make every path editable from the start and edit with Move.
- Choice (James): no Pen tool; a freehand line is fitted into a few clean points on release; points are edited with Move on any selected path (Figma 07 "Selected path — editing points"); the sub-tool bar shows whenever a path is selected (Figma 11). Frames 06, 10 and 10b are parked.
- My choice inside that: after Freehand or a shape, the tool switches to Move so the new path can be edited at once. To confirm with James.
- Why: Draw Motion must stay simple for people who are not designers. The geometry of tasks 1 to 5 stays as it is.

## 2026-11-24 UI scale 0.9 for the editor chrome
- Options: (a) CSS `transform: scale` on each part; (b) CSS `zoom` on each part; (c) rewrite every size in the CSS with a multiplier; (d) `zoom` on the whole page.
- Choice: (b). `zoom: var(--dm-ui-scale)` on the left panel, right column, top bar, bottom bar, zoom box, hint bar, toasts, scene label, sub-tool bar, sky and graveyard, with the dot grid spacing multiplied in its own rule. The number lives only in `src/editor/uiScale.ts` (`UI_SCALE`), set on the editor root as CSS variables.
- Why: `zoom` shrinks layout like browser zoom does (the 10px edges become 9px, the 50% centring still works), and pointer events still report true screen pixels. (a) leaves the layout boxes at full size, so gaps and hit areas would be wrong. (c) is many edits for the same result. (d) would also shrink the canvas and change pointer maths.
- Kept: 44px click areas on screen (every `::after` grows by `--dm-hit-extra` = 22 x (1/scale - 1) px, and the shared controls' minimum is 44 / scale); Fit leaves at least 48px around the scene; the canvas, pause markers, drawing layer and export are not scaled.

## 2026-11-24 Row drawings of shapes keep their proportions
- Options: stretch every path to the 116 x 32 row box (as before), or keep proportions for shape-like paths.
- Choice: a path whose ends are close compared with its size (`looksLikeShape`: end gap under 60% of the box diagonal) keeps its proportions; lines stretch as before.
- Why: a stretched star or spiral did not look like the shape the user just added.

## 2026-11-24 The Move box sits 8px outside the path
- Problem: a square's bottom-right point and the box's resize corner were in the same place, so a drag there moved the point, not the size.
- Choice: draw the box 8 screen pixels outside the path's bounds (Figma 10 shows about 6px), so the corner handle never covers a point.

## 2026-11-24 Motion Stack lift-and-move: stronger shadow, order changes on release
- Shadow: the prototype's values (22% and 10%) were almost invisible on the dark panel, so the lifted copy uses 55% and 30% with the same offsets and blur.
- When the order changes: at the moment of release (one undo step), before the 180 ms settle, so the canvas draws the new order at once; the settle is only the copy easing into the slot over the real, still hidden row.
- The indigo drop line is replaced by the open slot, as in the prototype.
## 2026-11-24 Night sky pieces are placed, not stretched
- Options: keep one picture and use `xMidYMid slice` (crops the sky at the sides), or split it.
- Choice: split. The clouds stretch; each small piece is its own SVG at its Figma size. The moon is anchored from the right edge (James), the stars, sparkles and bats by their share of the width.
- Why: nothing but the cloud bank changes shape, and the moon stays next to the right panel at every width. The old `night-sky.svg` stays as the source for the split script.

## 2026-11-24 Spec 4: scenes work like slides (James)
- Only one scene is ever shown on the canvas; several scenes never sit side by side.
- A project can have more than one scene. "Create new scene" opens the New scene window (Figma screen 05); "Create scene" makes it and switches the canvas to it.
- The Scene picker in the top bar ("Scene 1" with the arrow) lists the scenes and switches between them.
- Export exports the scene currently on the canvas.
- Not built in Spec 3; recorded for Spec 4.

## 2026-11-24 No hint bar while editing points (James)
- The Figma 07 hint ("Drag points and handles · Alt-click a point to switch corner/smooth · Delete removes a point · Esc when done") is removed; James hid it on screen 07. Editing works the same. The Pause point hint (Figma 11) stays. Fit still keeps room for it in short windows.

## 2026-11-24 No hint bars at all (James)
- The Pause point hint ("Pause point · Click a point to make objects stop there · Click again to remove · Esc when done") is removed too; James hid it on screen 11. With both hints gone, `HintBar.tsx` and its styles are deleted (James allowed it).
- Kept: the Pause point button tooltip "Click a point on the path to pause there", the red "You can only draw inside a scene" toast, and the first-time Shift hint toast.
- Fit still keeps the scene clear of the sub-tool bar and its tooltip in short windows.

## 2026-11-24 Clicking away unselects (James)
- With the Move tool, a click on empty scene or the empty workspace unselects the path; Escape does too when nothing is dragged. Clicks in panels and bars never unselect. Not an undo step.
- My choice inside that: a click on a moving object selects that object's path (it is "on the path", so it should not unselect). Objects are found at the preview's current moment with an unturned box around each.
- With nothing selected the right panel shows the Spec 2 placeholder "Pick a path to change how it moves." Figma frame 01 shows a Scene card there (Width, Height, px, Color swatches); it is not built yet (listed for Spec 4).

## 2026-11-25 Move box: objects scale with the path, and rotate (James)
- Resize scales the path's objects by the same factor; minimum object size 8 scene units (shorter side, font size for text). An object already under 8 is left as it is.
- Rotate: a ring just outside each corner (up to 16 px x UI scale), about the box centre, Shift snaps the total turn to 15 degrees. The turn is kept on the path as `rotation` (editor only, like `showLine`), so the box stays turned with the path and resize works in the turned frame. Pause points keep their fractions. Objects are not turned (Face Direction already turns them along the path).
- Not done: keyboard rotate. Arrow keys still move the box.

## 2026-11-25 Spec 4 answers (James)
- Shape and Text cards from Figma "Right Panel/Shape" 252:1277 and "Right Panel/Text" 252:1420 (dark mode, the editor's panels). Shapes get Triangle and separate Width and Height (`height` on shape objects, absent = `size`).
- Undo per scene.
- Direction (Forward / Backward) and the switch both stay; the "Reverse" switch is labelled "Back and forth" (Figma 36:1723). The engine keeps the name `reverse`.
- Face Direction per object (the path's setting is the default for objects without one).
- Scene gradients read from Figma 01 ("Right Panel/Scene" 36:1576): seven 135-degree gradients, listed in Spec 4 Requirement 7.
- Autosave added: the project and pictures in IndexedDB; reload opens the editor with it; the logo goes back to the start screen, where a new project replaces it.

## 2026-11-25 Figma page renamed; colour picker added to Spec 4 (James)
- The page to read is "Draw Motion — use this" (was "Draw Motion — Light (haunted)"); node ids unchanged; ignore "Draw Motion — Haunted". Updated in steering design.md and the Spec 4 requirements.
- Custom colour picker (Figma 256:5707, example 256:5780) is Spec 4 Requirement 7b and Task 10b, before the Scene card. It replaces the Violet swatch in every colour row. One undo step per pick (a gesture while the picker is open). Recent colours are kept on the project.

## 2026-11-25 Fonts in the Text card (James)
- A Font field opens the Font menu (Figma 258:5828): search, Popular (Inter, Poppins, Bebas Neue, Playfair Display, Pacifico), then all Google Fonts. The family list is bundled (no API key); a font is fetched from Google Fonts only when chosen or shown. New text is Poppins Bold. Weight only offers the font's weights. The export waits for the fonts and falls back to Inter (and says so) when one cannot load.
- Risk to know: fetching a font sends the browser's address to Google's font servers. No pictures or project data leave the browser. Self-hosting the 5 Popular fonts would avoid that for most texts; not planned unless James asks.
- The Custom colour swatch is 36 x 36 like the others (Figma updated).

## 2026-11-25 Simpler paths and pause points (James)
- No editable points: a selected path shows only its box (move, resize, rotate). Screen 07 is parked. `withCurve` stays (Freehand and shapes use it); the other point maths in `anchorEdits.ts` is kept with its tests until James decides (listed for him).
- Removing a pause: options were the card's x, a second click on the marker, or an x badge on the marker. Chosen: the x badge on hover or keyboard focus (Figma 260:5790). A click only selects.
- The x badge has a 44 px click area that overlaps the marker's; the marker's own 30 px disc is drawn on top, so a click on the marker always selects and never removes.
- Removing a marker that is not selected keeps the selection on the same marker (its index shifts down when an earlier one goes).
- Typed seconds: kept to hundredths; a comma works as the decimal mark; above 600 becomes 600; text that is not a number puts the old value back; Escape cancels. + and - still step by 0.5 from the current value.

## 2026-11-25 One panel about one thing (James approved; Figma 262:598)
- The Path, Feel and Motion Panel cards became one Path panel; rare settings sit in "More options". The old files were reused (PathCard.tsx holds PathPanel, FeelCard.tsx the Feel section, MotionPanel.tsx More options, PauseCard.tsx the pause popover) instead of new files, so nothing had to be deleted. Renaming them is a later choice for James.
- "More options" open or closed is project view state in the store (`moreOptionsOpen`), the same for every scene, not in undo; autosave (task 15) saves it.
- (Both later removed by James, 2026-11-25.) The summary and "Never shows in your video" are hidden layers in some Figma frames; James asked for both, so they show (as in the pause-point frames 262:6464 and 263:3479).
- "Pause here" sets the pause point's own seconds; objects with their own time keep it unless it now equals the new time. "Use the same time for all" drops every own time. Each is one undo step.
- The popover is chrome, so it is drawn at the 0.9 UI scale like the panels, centred under the marker and kept 8 px inside the workspace; its pointer always points at the marker.
- A press outside closes it; a press on another marker selects that one instead (the popover moves). Escape inside a field first cancels the typing, then closes.
- The tooltip uses `:has(:focus-visible)` so a mouse click does not leave it showing.

## 2026-11-25 Selection box and object names (James)
- The box has four handles now (Figma 03), but only the bottom-right one resizes, as James asked ("keep the existing scale and rotate behaviour"). Dragging just outside any corner still rotates.
- Names are stored on pictures and shapes (`MotionObject.name`), so "Star 2" keeps its name when "Star" is removed. Text has no stored name: it is always its own words. Objects from older scenes get names worked out on the fly (`objectNames`), numbered in scene order.
- Shape numbers take the lowest free number, so removing "Star 2" frees it again.

## 2026-11-25 Simpler object cards (James; Figma "Object cards — simplified, dark (25 Nov)" 269:2428)
- No Width, Height or Rotate fields: sizing and turning happen on the scene, on the object's box (task 7). Keyboard users still need a way: task 7 should give the box arrow keys for moving and a key for turning, to be agreed with James.
- Weight (Regular / Bold) became one B button; it is disabled for a font with one weight.
- The Figma notes also mention renaming by double-click and opening a card from a row of the pause popover's "Each object" list. James did not ask for these, so they are not in the spec yet.

## 2026-11-25 Simpler left panel (James; Figma 271:2605)
- The rows show V and P, so the keys work now. This replaces the 2026-11-24 rule "no key chooses a tool". They do nothing while typing or with Cmd or Ctrl (Cmd+P stays the browser's print).
- Path names are stored on the path (`Path.name`, editor only, never drawn). An empty name or "Path n" removes the field, so unnamed rows keep their number when the order changes.
- F2 also starts renaming, so the keyboard can do it too.
- The row picture keeps the path's proportions (Figma shows a wave as a flat 38 x 11 drawing), so lines and shapes use one rule.
- The drag dots' click area is 44 x 44 (6 px picture plus 19 px each side), so it reaches over the edge of the picture, like the old handle.
- The 4 unused SVGs stay (James).

## 2026-11-25 Pause popover in one step (James; Figma 276:2511)
- "All objects" is a real setting: it gives every object the time and drops their own times (`setPauseAll`). While the times differ it shows "–" with no unit; − and + then step from the pause point's own time.
- With one object (or none, on a new path) there is nothing to tell apart, so only the single big stepper shows; it sets the same `setPauseAll`.
- More than 5 rows scroll in a 240 px list (5 rows of 40 and 4 gaps of 10).
- James: double-clicking a path or object name renames it (R14.4); a row in the pause list only sets times and never opens the object's card.
- Unused now: `popover-back.svg` and `popover-chevron-right.svg` (kept until James says to delete them).

## 2026-11-25 Object keys and the empty card (James)
- + and - change size by 10% a press (pictures and shapes keep their proportions; 8-4096 px, text 8-400); [ and ] turn by 15 degrees (the Shift step of the pointer). Cmd or Ctrl with + and - stays the zoom. Objects cannot be selected before task 5 and 7, so the edits are built and tested now and wired in task 7.
- `/?empty=1` (development only, `import.meta.env.DEV`) opens the editor with no paths so the empty card can be checked against Figma. The built app ignores it.

## 2026-11-25 Preset paths (James; Figma 275:21401, presets 281:598)
- Line is a straight line through the middle, left to right, 40% of the scene's shorter side; Arc has two points and handles taken from the Figma icon, so its hump is about 0.37 of its width.
- Square and Star are gone from the presets. Shape objects (the Shape card's square and star) are not affected.
- The dots and eye now show on `:has(:focus-visible)`, so clicking the eye with the mouse does not leave them showing.
- Unused now (kept until James decides): `shape-square.svg`, `shape-star.svg`, `shape-circle.svg` (the Circle tile uses the new ring icon `preset-circle.svg`).

## 2026-11-25 All corners resize, thinner lines, black box (James; Figma 03 and 11)
- Each corner scales about the opposite one: the drag is turned into the box's own frame and mirrored for the left and top corners, so one scale rule serves all four.
- Cursor: nwse-resize on top-left and bottom-right, nesw-resize on the other two (not turned with a rotated box; CSS cursors cannot turn).
- The selected path's line in Figma 03 looks darker purple; James did not ask for that, so the line colour is unchanged (indigo).

## 2026-11-25 Stretching a path from its sides (James)
- The stretch happens in the path's own turned frame, so a turned path stretches along its box, not along the screen. Handles stretch with the points, so curves keep their look.
- Slack is HIT_PX (8 px on screen) either side of the edge line. The path's own line is checked first: otherwise a path could not be grabbed where it touches its box (its top, bottom or sides are exactly 8 px inside the box).
- A flat side (a straight line has no height) does not stretch; a stretch never goes below MIN_PATH_SIZE.
- Pause points keep their fractions; after a stretch they may sit at a slightly different spot, because the length along the path changes unevenly.

## 2026-11-25 "Add a pause" in the Path panel (James; Figma 278:6218, 278:8060)
- Pause mode reuses the store's `subTool: 'pausePoint'` state, so Escape, picking another path or another tool still turn it off as before.
- One pause per click: after adding, pause mode turns off and the new pause's popover opens.
- The faded marker is the exported Figma marker (`pause-marker.svg`) at 55%; the hint is chrome (drawn at the UI scale) centred 30 px above the marker's centre, as in the frame.
- Not deleted yet (waiting for James): `SubToolBar.tsx`, `SubToolBar.test.tsx`, `tools/subTools.ts`, `subtool-pause-point.svg`. The bar is no longer shown anywhere.

## 2026-11-25 Several paths at once (James; R16)
- Options: replace `selectedPathId` with a list everywhere, or add `selectedPathIds` next to it. Chosen: add it. One path keeps `selectedPathId` = id and the list = [id]; a group has `selectedPathId` = null, so every single-path panel and tool keeps working unchanged.
- The group box is never turned (plain box round every point), recomputed as the group changes; rotation turns each path about the box centre fixed at the drag start. Turning paths one by one keeps their own `rotation`, so a path picked alone later shows its own turned box.
- The rectangle selects paths whose line it touches (segment clipping), not just paths with a point inside, so a long straight line is caught anywhere along it.
- A press on empty scene unselects at once (as before); a drag then draws the rectangle. With Shift it keeps and adds.
- The rectangle's look is not in Figma: 1 px #000000 outline, rgba(168,162,158,0.18) fill (James: "thin black outline, light grey fill"). The Delete button uses the Figma danger colours (#FCA5A5 / #7F1D1D).

## 2026-11-25 Export popover (James; R17)
- The Export window is not built yet (task 16), so the popover's button hands the ticked scene ids to `TopBar`'s `onExport` and, with no handler, shows the hint "Export is coming soon". Task 16 passes the handler.
- The popover lives inside the top bar, so it shares its UI scale and centre; the bar is centred on the window, which is the scene's centre in Figma.
- A scene with no name of its own shows just "Scene n", never "Scene 1 · Scene 1".
- Escape on the popover is caught first, so it does not also unselect the path.
- Rows keep Figma's 12 px spacing (30 px click area) instead of the 44 px rule; flagged to James.
- The old top-bar files `top-checkbox.svg`, `top-caret.svg`, `top-divider.svg` are no longer used; not deleted (waiting for James).

## 2026-11-25 Target size rule (James)
- Options: 44 px for every control (old rule), or WCAG 2.2 AA 24 x 24 px with 44 px for main buttons. Chosen: 24 x 24 minimum, 44 preferred for main buttons, so the Export popover keeps Figma's 30 px rows. `design.md` and R10.2 updated.
- Deleted with James's approval (nothing imported them): `SubToolBar.tsx`, `SubToolBar.test.tsx`, `tools/subTools.ts`, `subtool-pause-point.svg`, `top-checkbox.svg`, `top-caret.svg`, `top-divider.svg`.

## 2026-11-25 Task 6 add tiles
- A new square is a fifth of the scene's shorter side (216 on a Reel); the spec gave no size.
- New text keeps the spec's white (R3.4), so on a white scene it is hard to see. The tile outlines light colours; the canvas does not. Flagged to James.
- Bad files show a toast (the app's one place for errors) instead of a hidden status line; the replace overlay keeps its own status line.
- Text uses the app font until the Font menu (task 9) adds Poppins.
- 2026-11-25 (James): new text is #17121F (already in the palette: Figma text/primary), not white. The tile outline for light colours is gone.

## 2026-11-25 Task 7 object box
- Resize from the centre, not from the opposite corner: an object's place is set by its path, so a fixed opposite corner would need to move the object off its path. The dragged corner still follows the pointer. R4.3 notes it.
- The preview holds still while a corner or the turn ring is held (playback paused, then resumed), so the object does not run away from the pointer. Options were: follow the moving object (hard to grab), or stop playback for good (surprising). Chosen: hold only during the drag.
- A press on an object selects it even where a line runs under it (objects draw on top). A path is still moved by its line or box space.
- The selected tile gets a 2 px #6366F1 ring (design.md accent for selected states); Figma has no selected tile.

## 2026-11-25 Task 9 fonts
- Family list: bundled from fonts.google.com/metadata/fonts (read once, 1,960 families with their upright weights, 62 KB), loaded with a dynamic import the first time the menu opens. Options were a Google Fonts API key (not allowed, R5.7) or a short hand-picked list (not "all fonts").
- All fonts rows show in Inter, as in Figma 258:5828; only Popular rows load their own typeface. Loading 1,960 typefaces to show a menu would be slow and heavy.
- The stylesheet asks only for weights the family has, because Google Fonts refuses a request for a missing weight.
- A font that has not answered in 8 s counts as missing; the canvas draws it in Inter.
- B: bold is 700 when the family has it, else its heaviest weight; plain is 400 or the nearest above.
- A text's name (rename on the card) now wins over its words, so renaming works for all three kinds.
- 2026-11-25 (James): no "replace" on tiles. Options were keeping the overlay (the middle of a picture tile replaced instead of selecting) or one action per tile. Chosen: the whole tile selects; replacing lives in the Image card only.

## 2026-11-26 "All fonts" previews (James)
- One request per batch of 10 with one `text=` for all their letters (Google Fonts applies `text` to every family in the request). Options were one request per font (10x the requests) or the full fonts (large files).
- Each look is registered under its own name ("DM Preview Abel") with the FontFace API, from the stylesheet text, instead of a `<link>`: a letters-only face under the real name could hide letters when the full font is picked later.
- Settle time 150 ms before a row counts as "in view", so a fast scroll does not fire requests.
- A failed name is not asked again in this session; it stays in Inter.

## 2026-11-26 Task 12 templates
- Motion is read from the Figma card pictures (path drawings and ghost frames) and the length lines; speeds come from tech.md's moving-time rule (`speedFor`). Figma has no exact scene layout, so positions are fractions of the scene, checked by a property test.
- "Everything inside it" (R2 test) means: every path point in the scene, and every object fully in the scene where it stops (end of the path). The sneaker may start partly outside, as its ghost does in Figma.
- Logo pop: three objects (sun picture, indigo circle, "LOGO" text) with spacing 0, so they move as one; the circle and text are a shape and a text so users can change them in their cards.
- Price-tag and Phone loops end with a short stop so the result can be read before it repeats.

## 2026-11-26 Task 13 start screen
- Cards draw the real template with `renderScene` instead of Figma's still pictures, so each card matches what opens, in every format. The cost: Figma's faded copies along the path are not shown.
- The app keeps the opened project in memory and does not change the address. Reloading goes back to the start screen until autosave (task 15).
- The sample scene stays reachable in development (`?sample=1`, `?empty=1`) for the visual check.

## 2026-11-26 Task 14 switching scenes
- Figma has no scene switcher (the top bar picker was removed, R17.1). Options: a menu on the scene label above the canvas, or tabs near "Create new scene". Chosen: a row of scene tabs just above the wooden bar, shown only with two or more scenes, like slides. Flagged to James for a Figma design.
- The New scene window starts on the current scene's format, so a new scene matches the others unless changed.
- Other templates' "about" lines are written in the voice of Figma's Product reveal line.

## 2026-11-26 Task 15 autosave
- One project is kept (key "current"), as R11 asks; pictures are Blobs keyed by picture id in their own object store. No new package (no idb wrapper): a small IndexedDB class.
- Template pictures and the sample are not stored: they ship with the app and load from its files.
- The dev sample (`?sample=1`) never saves, so the visual check never overwrites real work.
- The way back to the start screen (R11.4: "the Draw Motion logo") is not built: no Figma frame places a logo in the editor. Waiting for James.

## 2026-11-26 Task 16 export
- Several ticked scenes: one file per scene, not one joined video. Scenes can have different sizes, and H.264 needs one size per file. Flagged to James (a joined video of same-size scenes could come later).
- Length: a scene that plays once exports one lap; a looping scene exports whole laps for about 6 s (Figma's example is 180 frames at 30 fps). There is no length control in Figma 09.
- Files are made first and saved only on "Download MP4" (Figma 09c has that button), instead of saving at once like the dev page.
- The bubbles are the Figma drawing's own bubble shapes, moved with one CSS animation; it is the only @keyframes in the app, and it stops for reduced motion.

## 2026-11-26 Scene tabs and unused files (James)
- James's decision: keep the scene tabs as they are, dark tabs above the wooden bar. No Figma frame is needed for them.
- James approved deleting the 12 unused asset files listed in SPEC3_NOTES (nothing imported them). Deleted.

## 2026-11-26 Start screen v8
- Opening the app: (A) a saved project opens straight in the editor, as before; (B) always the start screen, with "Pick up where you left off". Choice: B. Why: the v8 frame puts the Continue row on the start screen; with A it would never show.
- Continue card name: (A) a new project name field; (B) the name of the scene on the canvas. Choice: B. Why: projects have no name and James asked for no new features; flagged to James.
- Tile pictures: (A) the Reel art cut to fill, as drawn in Figma; (B) the real template at the picked size, cut to fill the screen. Choice: B. Why: every template is already laid out for each size, so the tile shows what opens. The "crop it to fill" rule is kept: the screen is filled and the overflow cut.
- Tile class: the template tiles first reused `.dm-tile`, the Objects tray's class. Renamed to `.dm-ttile` (James found the clash).
- Saves now carry `savedAt` for "edited 5 min ago"; an older save without it leaves the time out.

## 2026-11-26 Logo in the editor and the star shower
- Wordmark: (A) load Raleway Bold from Google Fonts and write "DrawMotion" as text; (B) the Figma export with the words as outlines. Choice: B. Why: no font request, exact Figma shape, and the UI fonts stay Inter only.
- Leaving the editor: the logo waits for any save that is still due (the 1 s autosave timer, or a new project's first save), then shows the start screen. No question asked (James).
- The dev sample (`?sample=1`) never saves, so its logo is a plain picture, not a way out.
- Shower: three star elements, each on its own loop with a random 1.8-4.2 s gap, in place of one star on the editor's 7 s and 5 s rhythm. Why: "a few at a time" with the same star and flight code; the editor is unchanged.

## 2026-11-26 Custom size window
- Limits: 200 to 3,840 px in the Custom size window (James); the Scene card and the New scene window keep 16 to 4096. Why: only the start screen window was asked to change.
- Odd numbers round up (1081 becomes 1082), so the result is never smaller than what was typed; 3,839 becomes 3,840, still inside the limit.
- The last custom size is kept in the browser's localStorage (one small entry, nothing leaves the browser); a broken or blocked storage just forgets it.
- The size cards are one radio group and Custom is a plain button, because Custom no longer stays picked: it opens the window and then the editor.
- The dim lost its 6 px blur: Figma 321:6262 is plain black at 70%.
- The "‹ Path n" arrow steps 2 px with no transition, so it adds no motion for reduced-motion users and the stylesheet keeps its short list of transitions.

## 2026-11-26 Lines on top, one window style
- Drawing order while editing: (A) each layer's line, then its objects (before); (B) all objects, then all lines and markers. Choice: B (James). A layer's objects can now cover nothing of any line; the objects keep their own layer order, so the export is unchanged.
- Clicks: the pause markers' click circles were already a layer above the canvas and the drawing layer, so no click code changed; a test now holds that order.
- Windows: the dim is one class, `.dm-dim` (black at 70% and a 6 px blur, James), and the lift one class, `.dm-window` (the New scene window's shadow). This puts the blur back (it was taken out an hour earlier to match Figma 321:6262, which has none) and replaces the Custom size window's Figma shadow (0 20 48 black at 50%) with the shared one.

## 2026-11-26 Scenes side by side (James; replaces his decision of 26 Nov to keep the scene tabs)
- James's decision: all scenes sit side by side on the canvas like Figma frames (Figma 324:6125), and the scene tabs above the wooden bar go. This replaces "keep the scene tabs as they are" from earlier the same day.
- The "Heading" answer: "What are you making today?" stays centred; the 40 px offset in Figma was a slip (James).
- The editor's view stays the view of the active scene; the other scenes are drawn at their offset in the row. So every tool, the markers and the pointer maths work unchanged in scene pixels, and switching moves the view by the offset, so nothing jumps on screen.
- The gap is 200 scene pixels (Figma: 40 px between two 1920-wide scenes drawn 370 wide). Tops line up, as in the frame.
- Other scenes are still pictures where their motion comes to rest, with no lines, because only the active scene is edited and played.
- A new scene goes at the end of the row (was: right after the current one), as James asked.
- Outline: James asked for 1 px; Figma 324:8045 draws 2 px. The build uses 1 px, 4 px outside the scene, 6 px corners as in Figma.
- `SceneTabs.tsx` and its CSS are no longer used but are kept (no deleting without James). Ask James before removing them.
- Time readout: whole seconds, to the nearest second, so the first number reaches the length at the end; the readout renders only when the second changes.

## 2026-11-26 Active scene outline and the old scene tabs (James)
- James's decision: the active scene's outline stays 1 px #8B6CF0. Figma 324:6125 is now updated to 1 px, so the build and Figma agree.
- James approved deleting the unused scene tabs: `src/editor/SceneTabs.tsx` and its CSS (`.dm-scenetabs`, `.dm-scenetab*`). Nothing imported them; no test covered only the tabs (the tab test had already become the side-by-side test). Deleted.

## 2026-11-27 The start screen never scrolls (James; replaces "short windows scroll")
- James's decision: the start screen never scrolls; everything fits at once. His redesign gives the start screen its own graveyard (Figma 333:6305): a ground strip and two small edge groups, so the middle is clear. Design height 831.
- How it fits: one plain function, `startLayout(width, height, withContinue)`, sets three page values: the gap share (gaps shrink first, down to a quarter), the scale (then everything shrinks together; drawn with CSS zoom), and an offset that centres the Figma block on a tall window.
- The template row also narrows so it never reaches the right edge group (170 px): at 1280 wide that is scale 0.94, tiles 176 px.
- The ground strip is never scaled (always 30 px); the edge groups keep their Figma size.
- Wider than 1440, the banner stays 1360 wide, centred (nothing grows past Figma).
- The editor's graveyard is unchanged. The old full graveyard file is still used by the editor.

## 2026-11-27: What a window focuses when it opens
- Options: (a) the first button, (b) the checked option, (c) the window box itself (`tabIndex={-1}`).
- Choice: (c) for the intro guide, New scene and Export windows. The Custom size window keeps focusing its Width field.
- Why: James wants the focus ring only after Tab. Browsers can treat programmatic focus on a button as `:focus-visible`, so (a) and (b) showed a ring on opening. Focusing the box keeps keyboard users inside the window (Tab reaches the first button next) with no ring until they move. The Width field is the one thing people type first, so it keeps focus.

## 2026-11-27: Arrow keys in the intro guide and the focus ring
- Options: (a) leave focus on the clicked button (Chrome then shows the ring after →), (b) always move focus to the guide box on ← and →, (c) move it to the box only when the button was not reached with Tab.
- Choice: (c).
- Why: James wants the ring only after Tab. (b) would throw a keyboard user's place away; (c) keeps it for them and hides the ring for mouse users.

## 2026-11-27: How the step tour finds its targets and moves on
- Options for finding targets: (a) CSS class names, (b) a `data-tour` attribute on each target. Choice: (b). Why: class names change with styling; the attribute says what it is for.
- Options for moving on: (a) only the Next button, (b) watch the store (new path, new image, new pause, a feel changed) and clicks (any feel, Export). Choice: (b), Next still works. Why: James asked that a step moves on when the user does it.
- When a target is missing (steps 2-4 need the Path panel): select the selected or first path; with no path at all, go to the Export step. Why: the user must never be left with a tour that shows nothing.
- The dim lets clicks through (`pointer-events: none`), because step 1 asks the user to drag on the scene, which the dim covers.
- Steps 1 and 5 draw the same ghost SVG mirrored with CSS (`scaleX(-1)`), as Figma mirrors that layer; one exported file.

## 2026-11-27: One shared ghost tooltip
- Options: (a) add the ghost to each of the three tooltip styles, (b) one `Tooltip` component in `src/ui`; each control keeps a small class that only places and shows it.
- Choice: (b). Why: James asked for one shared component, and the white preset and top bar tooltips no longer match Figma 338:8100.
- The shortcut format follows Figma ("Undo ⌘Z", "Redo ⇧⌘Z"), with "Ctrl+Z" and "Shift+Ctrl+Z" off a Mac.
- Not changed: the browser's own `title` tooltips (feel descriptions, "the path is full"); they cannot carry a ghost. The Figma example "Draw a path P" has no tooltip in the app yet (the key letter is on the row), so none was added.

## 2026-11-27: A hugging selection box with the old hit areas
- Options: (a) move every hit area in with the box, (b) keep every hit area exactly where it was, (c) put the resize area on the new tiny handles and keep the grab, stretch and rotate areas where they were.
- Choice: (c). `BOX_PAD_PX` is 0 (the drawn box), `GRAB_PAD_PX` 8 grows it for grab, stretch and rotate.
- Why: (a) would bury the stretch area under the path's own line, since the box now sits on it. (b) would leave the visible handles outside their own resize area. With (c) every area keeps its old size.
- Side effect: on a flat line, a corner handle now sits on the line's end, where its first object rides. A press on that handle resizes the path; the rest of the object still selects it.

## 2026-11-27: How the intro guide pictures move
- Options: (a) rebuild each picture in CSS or React, (b) draw the Figma SVG inline and animate its own parts, (c) export animated files.
- Choice: (b). Why: the pictures stay the Figma exports; only class names were added to the parts that move. Ids get a per-slide prefix so inline SVGs never clash.
- Slide 4's chips change from white to dark text. Each chip has both label colours (the same Figma path, twice) and the pick fades between them, because only see-through may change.
- Slide 4 has no dot in Figma, but the animation asks for one. It is a small dot (r 7) in slide 3's orange #FFB547, hidden in the still frame.
- Slide 5's back cards have their own play icon and "MP4" behind the front card; they are hidden while the cards fan out, or they would peek out.

## 2026-11-27: Making the web's threads follow their pumpkin and star
- Options: (a) move the thread with the object (its top would come loose), (b) stretch the thread from its top by the same distance.
- Choice: (b). The three threads were one path in the Figma export; the pumpkin's and the star's threads are now their own paths (the same lines), so they can stretch alone. The spider's thread stays still, because only the pumpkin and the star were asked for.

## 2026-11-27: What the Export popover ticks, and one scene name
- James changed his 2026-11-25 rule "all scenes ticked": now only the scene being edited is ticked when the popover opens.
- Scene names: options were (a) keep "Scene 3 · James" in the export list only, (b) one name everywhere. Choice: (b), `sceneDisplayName` in the store. Why: James asked for the same name in the list, the label above the canvas and the file names. The stored name already was "James" or "Scene 3", so only the list's prefix had to go.
- Differs from Figma 287:6534 ("Scene 1 · Intro"); James's call.

## 2026-11-27: The dash of the path line
- James asked for a dashed 1.5 px line but gave no dash size. Choice: 6 px drawn, 4 px gap, in screen pixels (the same at any zoom), with flat ends so the dashes stay crisp. Easy to change: `LINE_DASH` in `renderScene.ts`.

## 2026-11-27: When a background counts as dark
- Options: (a) a fixed brightness cut-off (for example HSV value under 50%), (b) WCAG luminance: use whichever of black or white has more contrast with the background.
- Choice: (b). Why: it follows how bright a colour looks to people (a bright purple like #6200E1 gets white, a bright orange gets black), and it is a known rule. A gradient counts by the average luminance of its two colours.

## 2026-11-27: When the path line counts as too close to the background
- Options: (a) contrast ratio, (b) how different the two colours look (CIE76 colour difference in Lab), as James asked ("by how close the two colours are").
- Choice: (b), white when the difference is under 25. Examples: #5B5FEF 4, #8B6CF0 10, #6B3FD8 18 and #3B82F6 23 get white; #6200E1 43 and #1E1B4B 59 keep the purple. A gradient gets white when either colour is that close. The cut-off is one number, `LINE_MIN_DIFFERENCE`.

## 2026-11-27: Path lines under the objects, the selected one on top
- Replaces 2026-11-26 "every path line on top of the objects".
- Options: (a) every line on top (it crosses every picture and makes the scene busy), (b) every line under (a big picture hides the line while you edit it), (c) under by default, the selected path's line on top while it is selected.
- Choice: (c), James's call. Why: the scene looks like the video when nothing is selected, and the path you are working on is always fully visible, so pause points can be added or moved along it. Canva does the same in its motion paths: the path sits under the object it moves.
- Pause markers stay on top of the objects for every path, as before, so a big picture never covers one and a click on one always picks it. The line being drawn is on top too.

## 2026-11-27: Lighter windows over the dim
- James's call, 27 Nov. In Figma the windows are #1C1917 (Custom size #26221F); on the 70% dim they were hard to tell apart from the page.
- Choice: one shared look in `.dm-window`, so every window and any later one gets it: surface #292524, boxes inside one step lighter #36312F (size preview, inputs, the Size field, notes, the Custom size Cancel, the New scene side panel), and a 1 px white 8% border drawn over the content (`::after`), so a full-width picture or side panel never hides it.
- Kept: the 70% dim with its blur, the corners, the purple buttons, the text colours, and the controls that already sat lighter (#404040 tabs and Cancel).
- Not changed: the editor panels and the small popovers (Export popover, pause card, font menu, colour picker) stay #1C1917.

## 2026-11-27: No caption under the Custom size preview
- James's call: the caption "1200 × 800 · 3:2" repeated the Width and Height boxes, and the preview already takes the shape. The preview box stays. Differs from Figma 321:6020.
- The now unused helpers (`previewLabel`, `ratioLabel`) and the `.dm-customwin__label` style were kept, since James asked that nothing else be deleted.

## 2026-11-27: Custom size snaps instead of warning
- James's call: no "Between 200 and 3,840 px" line and no error message. A number out of range snaps to the nearest limit when you leave the box or use the size, so nobody gets stuck. Differs from Figma 321:6020.
- Also shown on leaving: an odd number becomes the even one it would be anyway (an MP4 needs even sizes). Before, the removed line told you; now the box shows it.
- "Use this size" is off only while a box holds no number (empty or letters).
- With the ratio kept, the other side follows only a number already in range while typing, so a half-typed "18" does not make it jump; on leaving the box it follows the snapped number.
- `helpText` and its style stay, unused, since nothing else was to be deleted.

## 2026-11-27: How the cauldron glow breathes
- James asked for more opacity and colour intensity, slowly, 2.4 s a breath.
- Choice: animate two plain SVG values only: the glow shape's opacity (0.65 to 1) and its gradient's centre stop-opacity (the Figma 0.45 up to 0.75), so the green deepens without changing its hue. Rejected: a CSS filter on the SVG shape (uneven support on SVG parts) and swapping colours (it would not be the Figma green).
- Same start and end values, ease-in-out, so it never jumps when it loops.

## 2026-11-27: The step tour on a blank canvas, and no preset tooltips
- Replaces "with no path at all, the tour goes to Export" (it showed only 2 of the 5 steps to new users). Choice (James): add a starter Arc, the Arc preset's own, in the middle of the scene and selected, so steps 2-4 can point at Image, Feel and Add a pause. It is a normal path: one undo removes it.
- The preset path tiles lose their tooltips (James): the name under each tile says the same. The buttons keep their spoken names. Their tooltip style is kept, unused.

## 2026-11-27: The tour takes back its starter Arc
- James's call: when the tour ends (Skip, or Done on the last step), what the tour added goes, so a blank project is blank again, and no undo step is left behind.
- How: `forgetPath` takes the path out of the scene and out of every undo and redo snapshot, then drops any step that became the same as its neighbour. Rejected: an ordinary delete (it would leave an undo step that brings the Arc back).
- Never the user's work. Their own paths stay. If they put an object or a pause on the starter Arc, it has become theirs and stays too: removing it would delete their picture. This follows "never remove objects or pauses the user made", which James also asked for.
- Opening Export on step 5 also ends the tour, but keeps everything: the user is exporting what they see.

## 2026-11-27: Export done window v3 choices
- Title: projects have no name of their own, so the title is the exported scene's own name ("Mary's sneaker reel"), or "Your video" when the scene was never renamed (so it does not repeat "Scene 1" under it).
- Ready for tags (James asked for sensible ones): 4:5 is Instagram feed and Facebook; 16:9 is YouTube and Websites, as the start screen's size cards say; a custom size shows no tags.
- A wide video gets a 336 wide box (252 would make it tiny); tall and square ones are 252 wide as in Figma, never taller than 448.
- Several scenes: the first one plays; the button says "Download 2 MP4s" and saves every file.
- A GIF shows as a picture with no play controls (a browser cannot pause a GIF).
- "Export again" is gone (James: the x goes back to editing; Export can be pressed again from the top bar).

## 2026-11-27: Spec 5 "Describe it" choices
- Model: Amazon Nova 2 Lite on Amazon Bedrock (James): Amazon's own model fits the AWS sponsor story better than one from another company. Region eu-north-1 through the `eu.amazon.nova-2-lite-v1:0` profile. Not switched on yet: the mock answers until `SETUP_PROVIDER=nova` and the SDK are added in `api/setup.ts`.
- Host: the server function is a Vercel function, as James asked. tech.md still says Netlify static hosting; the static build is unchanged, and the function needs Vercel (or a port of the one file). (Later the same day: tech.md now says Vercel, see "Hosting is Vercel" below.)
- Limits are counted in memory in the function, per instance, reset each day. Options: in memory, or a shared store (Vercel KV). In memory is enough for a demo and needs no account; a busy day across several instances lets a visitor go a little over 5. A shared store would make it exact.
- Visitor: a random id kept in the browser (`x-dm-visitor`), falling back to the address. No login, nothing personal.
- The size chip decides the size. The scene is built at the chip's size even if a model answers with another; the first step shows the chip's size.
- Recipe build: the template's first path takes the preset shape in the middle (40% of the shorter side, like the preset tiles), the feel and the pauses. The template's own hold at the very end stays (Price-tag drop rests at the bottom). Pauses hold 1 s. Extra text lines ride on the path in white on dark scenes and dark ink on light ones.
- The photo replaces the template's first picture at that picture's size, keeping the photo's own shape.
- While it sets up, the templates are faded and also inert, so they cannot be clicked or reached with Tab.
- While waiting for the answer, one step reads "Reading your words…" (Figma shows only the recipe's steps).
- The size menu is not in Figma: a small white list in the chips' look. "Custom…" opens the Custom size window, whose "Use this size" now sets the size instead of opening a blank scene.
- The Continue pill replaces "Pick up where you left off". The heading row is as tall as the pill (47), so a short window never pushes the pill onto the banner.
- Secrets: the git pre-commit hook blocks AWS-looking keys and only flags other model ids (a mention in a doc should not stop a commit). The hook file lives in `scripts/git-hooks/` and was copied into `.git/hooks`; git config was not changed.
- `ContinueCard.tsx` is no longer used. It is left in place until James says it can be deleted.

## 2026-11-27: Hosting is Vercel (James)
- Options: Netlify (the first plan, static only) or Vercel. Choice: Vercel, live at trydrawmotion.vercel.app.
- Why: the "Describe it" server function `api/setup` runs as a Vercel function, next to the static build.
- tech.md now says Vercel. Older notes that mention Netlify are kept as history (for example the 2026-11-23 BUILD_LOG line about `public/_redirects`).

## 2026-11-28: Live AI switched from Nova 2 Lite to Gemini 3.5 Flash Lite (James)
- Why: James's AWS account is blocked from running any Bedrock model. Every call fails with "ValidationException: Operation not allowed", on Nova 2 Lite and Nova Lite, in-region and cross-region. AWS support case 179580318700155 had been unassigned for over 24 hours.
- Options: wait for AWS (risky before the 3 Dec deadline), or switch to another provider and keep Nova ready. Choice: Google's Gemini API with `gemini-3.5-flash-lite` as the live provider; Nova 2 Lite stays wired as the second option, still our first choice for the AWS sponsor story. Switch back with `SETUP_PROVIDER=nova` if AWS unlocks the account before 3 Dec.
- How: a REST call (no SDK, nothing to install), the key in the `x-goog-api-key` header from `GEMINI_API_KEY` (a Vercel secret). Structured output with a JSON schema of the recipe, thinking level `minimal`, `maxOutputTokens` 400. No temperature: the model ignores it and later models reject it. The answer still goes through `parseRecipe` on the server and in the browser.
- Provider choice: `SETUP_PROVIDER` (`gemini`, `nova`, `mock`) wins; unset means `gemini` with a key and `mock` without, so local dev and tests need nothing.
- A Gemini 429 shows the "Lots of people are setting up posts right now" line (it is a limit for everyone). It still counts toward the visitor's 5 a day; refunding it was not asked for.
- On the server timeout the Gemini call is aborted, so a slow answer does not keep the function running.
- `SYSTEM_PROMPT` is shared by Gemini and Nova, so Nova gets the better instructions too. The Nova call itself is unchanged.
- Privacy line: always shown, also in local dev where the mock answers. It sits under the "Try:" row, inside the banner (11 px, white at 60%). Not in Figma.
- The secrets hook now allows `gemini-3.5-flash-lite` and Nova 2 Lite, and blocks Google API keys (`AIza` and 35 characters).

## 2026-11-28: Job A ("Apple look") rules and choices
- Privacy line removed on purpose (James): "What you type is sent to Google's Gemini AI to set up your post. Your photo stays on your device." was added in the Gemini job. It is not in Figma and James decided it is not needed. Its CSS and tests went with it.
- Dollars and things everyone knows (James: the judges are global). No naira, Ankara or jollof anywhere in the app, examples, AI instructions, tests or demo data. The rotating examples: "Make a bouncy reel for my new sneakers, 20% off this week" / "My burgers are $12 each, make the price drop in" / "We're opening our new shop this Saturday, make it exciting" / "Show off my handmade leather bags, slow and classy". The AI example is now "Burgers, $12 each" -> price-tag-drop, steady, texts "Burgers" / "$12 each" / "Order now"; $ is the first price sign in the instructions. The price-tag template shows "$45". The mock still finds ₦, €, £ and $ prices, so any currency works.
- The prompt box gets no outline, ring or glow on click or typing (James): it keeps its lavender 1.5 px edge. Buttons and chips keep their keyboard focus rings.
- Figma wins over James's written list where they disagree (James's rule for Job A). So the prompt box uses Figma's own glass #1C1C1E at 86% and the chips #2C2C2E at 94%, added as tokens (`--dm-glass`, `--dm-chip-fill`), not our #1C1917 panel colour.

## 2026-11-29 Job A choices
- **Credits.** voice-glow and distortion-waves are by Jakub Antalik, libraries.dev (MIT). Credited in README.md (new) and here.
- **Prompt limit 600, no counter.** James: no counter; if there is a limit, at least 600. Options: no limit (the model call grows with it), 200 (too short for a seller's sentence), 600. Chose 600 (`PROMPT_MAX`), checked in the browser and on the server.
- **Pill recipe.** Options: fixed paddings per button (the old "4 px more on the right"), or one `.dm-pill` class that works the padding out from height, font and icon (Haz / Ariakit). Chose the class: one rule for every pill; `src/ui/pill.ts` mirrors it for tests. Where Figma has other paddings (Skip 16 a side) the recipe wins, because James set it later for exactly those buttons.
- **Corner smoothing.** Options: CSS `corner-shape: superellipse()` (tighter than Figma, Chrome only), an SVG background per box, or clip-path with figma-squircle's own path. Chose clip-path + figma-squircle: the exact Figma curve, any browser with `clip-path: path()`. Shadows a clip would cut off are drawn by an SVG just under the box (only what falls outside it); strokes are an SVG inside it. `<Squircle shadows="css">` reads the box's own CSS shadow and radius so the values stay in the stylesheet.
- **Fills as their own layer.** The left tab and the top bar draw their fill as a smoothed layer under their content (z-index −1 in their own stacking context) instead of clipping themselves, because tooltips and the Export popover hang outside them.
- **Window defaults in `:where()`.** The shared `.dm-window` surface, box and shadow are defaults at zero specificity, so each window's own Figma values win wherever their rules sit.
- **No panel shadows.** Figma's Apple-look panels and top bar have no effects, so the editor's panel shadow went (Figma wins); asked James to confirm in QUESTIONS.md.
- **Removed texts.** "Scene N · fresh out of the cauldron.", the Ready for tags, template durations and "Draw your own path", "Setting up your post…", "Spacing, smoothness, direction, loop", the New scene "Best for…" line and template description (James, 28 Nov: filler).
- **Path rows show their objects.** design.md (25 Nov) said "no list of objects", but the Apple-look frame 419:12273 has the objects under the name in grey; Figma wins.
- **New-scene wave.** distortion-waves `type="center"` drawn as colour only (`capture={false}`) over the new scene, so the live canvas and its tools never sit under a picture; it plays only when the scene count goes up.
- **The card gap and the heading gap are fixed.** The start screen still never scrolls, but these two are parts of Figma frames (a 188 x 222 card; 41 to the cards), so only the other gaps shrink.

## Job B (29 Nov)
- **Free-form plan, no templates.** Options: templates as examples, closest-template fallback, or free design. Chose free design with no fallback (James's ai-motion-brain.md beats his earlier Job B text). A failed plan gives a kind line and keeps the prompt.
- **Versions on a left rail.** Options: a strip under the result (James's text) or Figma's left rail (52 wide). Chose Figma; asked in QUESTIONS.md.
- **Repair as a fixed-point loop.** One pass was not idempotent (rounding moved boxes again). `repairPlan` repeats `repairOnce` until nothing changes (max 5).
- **Size caps instead of a looser test.** A huge wrapped text was taller than the frame, so the containment test failed by a hair after shrinking. Options: loosen the tolerance, or shrink the text until it fits. Chose shrinking (to 90% of the frame height), plus scale and photo size caps; the 3/1000 tolerance stays for rounding only.
- **Context as text, never a picture.** Edit with AI sends the plan JSON (≤3800 chars) or a plain summary. Keeps the photo in the browser.
- **Stage classes renamed `dm-rstage*`.** The old `dm-stage__*` names belong to the canvas scene labels.
- **Old recipe files kept.** `recipe.ts` and `buildFromRecipe.ts` are unused but not deleted (ask first); QUESTIONS.md #9.
- **Figma blur numbers as CSS.** Options: copy Figma's blur value (Job A did: 30) or the CSS that `get_design_context` gives (15). Chose the CSS, since Figma's background blur is twice the CSS radius; the start box changed from 30 to 15 too.
- **Stage actions in the window's corner.** Options: keep them at the 1440 design's corner (206 px in from the edge on a 1430 x 757 window) or pin them to the window. Chose the window corner, shrunk like the rest.
- **Stage chips do something.** Figma shows the photo's x and the size chevron, so they work: the x leaves the photo out of the next version, the chevron opens the size menu (three formats, no Custom). Rejected: chips that only look like Figma.
- **Export check in a real browser.** Options: a Node test with fake encoders (the existing tests already do that), or the real WebCodecs and gifenc in the browser with frames read back. Chose the browser: only that shows the encoded frames match the preview. The frames are saved through a dev-only server endpoint, limited to one folder and plain PNG names.
- **Opacity added to the check scene.** The stand-in designer never changes opacity. Options: change the designer, or set 60% → 100% on the photo only in the check. Chose the check, so the designer (and its contact sheets) stays the same.

## James's answers to QUESTIONS.md (29 Nov)
- **Earlier defaults kept** (QUESTIONS 1-5): no panel shadows, bars 10 px from the edge, Edit with AI only once it works, the pill recipe on Skip, the size menu 4.1 px left of the chip.
- **Old recipe files deleted** (QUESTIONS 9, James approved deleting only files nothing imports). `limits.ts` first got its own `PROMPT_MAX`, `VISITOR_DAILY` and `cleanPrompt` (with `limits.test.ts`), so nothing in the app imports the recipe any more. Deleted:
  - `src/ai/buildFromRecipe.ts`: built a scene from a recipe and a template; imported only by its own test.
  - `src/ai/buildFromRecipe.test.ts`: its test.
  - `src/ai/recipe.ts`: the recipe type and `parseRecipe`; imported only by `buildFromRecipe.ts` and its own test.
  - `src/ai/recipe.test.ts`: its test (the prompt-limit test moved to `limits.test.ts`).
  - Kept: `src/templates/templates.ts` and `images.ts` (the start screen's and New scene's templates still use them).
- **vercel.json** (QUESTIONS 11): `/api/setup` gets `maxDuration` 30 s.
- **Live Gemini run** (QUESTIONS 6): on a Vercel preview, so the key stays in Vercel. One push of `spec5-ai-setup`, approved.

## 2026-11-29: No uppercase option (manual controls)
- Options: keep an Uppercase switch / remove it.
- Choice: removed from the scene, the plan and the schema. The AI writes capitals in the text itself; the stand-in designer now uppercases its hook and offer.
- Why: James: people type capitals themselves. One field less to keep in sync. Plan weights became 400/700/900 to match Regular, Bold and Black.

## 2026-11-29: Waiting and failing (AI set-up and new versions)
- Options: a separate timeout line only / one kind line with Try again for every failure that a retry can fix.
- Choice: server errors, network errors, unusable answers and the 25 s timeout all show "That took too long. Try again" plus a Try again button. The two daily-limit lines stay as they were, without a button (a retry cannot help).
- Why: James: never show a technical error or a status code. One line is easier to understand than five. The prompt stays in the box, so one tap resends the same prompt and photo setting.

## 2026-11-29: Tooltips lose the ghost (Figma 338:8100, updated)
- Options: keep the ghost / remove it.
- Choice: removed. Padding is 6 top and bottom, 10 left and right. Black 90%, radius 8, Inter Medium 12 white.
- Deleted with James's approval ("remove the ghost tooltip CSS and asset if nothing else uses them"). Nothing else imports them (checked with grep):
  - `src/ui/assets/tooltip-ghost.svg` (only `Tooltip.tsx` and one test used it)
  - CSS rule `.dm-tip__ghost` in `src/ui/ui.css`
  - the ghost `<img>` in `src/ui/Tooltip.tsx`
  - The tour ghost (`src/app/guide/assets/tour-ghost.svg`) and the slides are not tooltips and stay.

## 2026-11-29: AI waiting times 15 s, 30 s, 27 s, 35 s (changes 3b8d2fb)
- Options: 10 s / 25 s / 22 s / 30 s (before), or 15 s / 30 s / 27 s / 35 s.
- Choice: "Taking a little longer…" after 15 s; the browser gives up at 30 s (`TIMEOUT_MS`); the server's provider call at 27 s (`TIMEOUT_MS` minus 3 s, `PROVIDER_TIMEOUT_MS`); `vercel.json` `maxDuration` 35 s for `api/setup.ts`.
- Why: James: a plan can take 10 to 20 s on a slow model, and 10 s made the "longer" line show on normal waits. 30 s is still short enough that nobody thinks it hung. Each limit is above the one inside it (27 < 30 < 35), so the server answers before the browser gives up, and Vercel never cuts the function off before the server answers.

## 2026-11-29: Fix the deploy, and make the AI think (Job: real AI on the preview)
**Why the real AI never ran.** On the Vercel preview every `/api/setup` call returned 500: `ERR_MODULE_NOT_FOUND: Cannot find module '/var/task/src/ai/limits'`. Node runs the function as ESM and needs a file extension on every relative import; our code (and everything it imports from `src/`, such as the whole engine) imports without extensions. What James saw locally was only the stand-in designer.
- Options: (a) add `.js` to every relative import in `server/` and in all the `src/` files the function reaches (about 40 files, easy to break again); (b) bundle the function into one file.
- Choice: (b). The source moved to `server/setup.ts` and `server/mockDesigner.ts`; `scripts/bundle-api.mjs` (rolldown, already installed with Vite) writes `api/setup.js`, which has no relative imports. It is committed (Vercel finds functions in `api/`), and `npm run check` rebuilds it first. `server/bundle.test.ts` loads it in plain Node and sends a request, so a function that cannot load fails `npm run check`. `vercel.json` now names `api/setup.js`.
- The secrets hook now allows `gemini-3.5-flash` (it allowed only Flash Lite and Nova 2 Lite).

**Flash with medium thinking.** Model `gemini-3.5-flash` (not Flash Lite), `thinkingLevel: "medium"` (`minimal` means no thinking). Thinking tokens count against `maxOutputTokens`, so the cap is now the plan's 2,000 plus 8,000 for thinking. Why: Flash Lite with no thinking wrote plans that looked like nonsense; a plan needs a concept before it needs numbers. Cost: James's estimate is about 4 to 5 cents per answer (medium thinking makes it a few thousand output tokens), well under the 5 set-ups a visitor a day cap. [check: the real cost needs one run on the preview]

**Concept first.** The plan's schema starts with `concept`: `idea` (one sentence) and 3 to 4 `beats` `{from, to, what, why}`. The model writes the concept, then the plan. `conceptProblems` checks that every object starts inside a beat (0.5 s slack) and no beat leaves the scene; if not, the server asks once more, and the second answer is taken (the repair stretches a beat to cover an object, so the AI's design is not thrown away). The concept is optional in `parsePlan` (older plans have none) and is kept in each version, so Edit with AI sends it back.
- Options for a plan that disagrees with its concept: reject (502) / retry once then take it / always take it. Chosen: retry once then take it; an error for an untidy timing would be worse than a slightly off beat.

**The product photo goes to Gemini.** A 512 px JPEG (quality 0.8, base64, at most 300,000 characters, only with `hasPhoto`) is sent as its own image part so the AI can use the product's colours, shape and place. This changes the old rule "the photo never leaves the browser": product.md and ai-setup.md now say so. The full-size file stays in the browser; the JPEG is not stored or logged. The picture is made in the browser (`src/ai/photoJpeg.ts`); a browser that cannot make it simply sends no photo.

**Edit with AI** sends the whole current plan with its concept as `context` (up to 12,000 characters; a plan is about 6,000), not a summary; the prompt asks for the whole new plan. Only a scene that came from no plan (the editor's own) still gets a words summary.

**Repair is watched.** In development only, `logRepair` writes how many values the repair changed of the AI's plan (`[repair] where: n values changed (what)`), to see whether repair is undoing the design.

**Loading lasts at least 10 s.** A plan shows no earlier than 10 s after Send, on the start screen (the steps "Drawing the path…" run inside that time) and for a new version. Cancel and Stop work at any time. The 15 s "Taking a little longer…" and the 30 s limit are unchanged. Tests set the floor to 0.

**"Stand-in AI" label.** The server marks an answer from the stand-in with `standIn: true`; development builds show a small "Stand-in AI" label, so it is never mistaken for the real AI.

## 2026-11-29: The preview returned 500 {"error":"failed"}: log it, and send Gemini a schema it accepts
- **What we knew:** after the bundle fix, `POST /api/setup` returned 500 after about 5 s with no runtime log. A 5 s answer means Gemini replied with an HTTP error and we swallowed it.
- **Log:** a failing provider now writes one safe line: `[setup] gemini 400 INVALID_ARGUMENT: <Google's message>` (status, Google's status word, the message cut to 300 characters, key-shaped strings removed). A cut-off answer logs its finish reason (`MAX_TOKENS`), and an unusable plan logs one fixed sentence. Never the prompt, the photo, the key, the context or the plan. Tests check this.
- **Schema, checked against Google's structured-output page:** Gemini lists these keywords: types, `enum`, `properties`, `required`, `additionalProperties`, `items`, `minItems`/`maxItems`, `minimum`/`maximum`. It does not list `pattern` (our colour and id patterns) and says `minLength`/`maxLength` are stripped. It also rejects a schema that is too complex with `400 INVALID_ARGUMENT` (many optional fields, large array bounds, long enums). Changes: no `pattern`, no `maxLength`, no `minimum`/`maximum` or array bounds except the concept's 3-4 beats; the weight is an integer with a hint (not a numeric enum), and `parsePlan` reads any number as the nearest of 400/700/900; the optional object fields (`text`, `style`, `shape`, `color`, `size`) are required and nullable, and `stripNulls` takes the nulls out before the check. Every limit that left the schema is still in the prompt and in `parsePlan`/`repairPlan`.
- **Not changed, checked:** `thinkingLevel` is `medium` (lower case, in `thinkingConfig`; Gemini 3.5 Flash allows minimal, low, medium, high), `maxOutputTokens` is 10,000 (the model allows far more), the photo is `inlineData` with `mimeType` `image/jpeg`. I could not call Gemini from here (the key lives only in Vercel), so whether the schema was the reason is still unproven: the log line will say.
- **What the visitor sees:** only a real timeout (the browser's 30 s, or a 504) says "That took too long. Try again" with the button. A 500, a 502 or a network error shows the normal line "I couldn't set that up. Try different words, or pick a template below.", with no button.

## 2026-11-29: No in-product privacy or data-sharing line (James, 29 Nov)
- Options: keep a rule that the app must show a privacy / data-sharing line (the 28 Nov line under the prompt box, R6.2 in the ai-setup spec) / remove the rule.
- Choice: removed. Kiroween does not require it and James does not want it in the UI. Nothing in the app shows one, and none may be added.
- Changed: `.kiro/specs/ai-setup/requirements.md` (the requirement is marked withdrawn), `.kiro/specs/ai-setup/tasks.md`, `.kiro/steering/ai-setup.md`, `.kiro/steering/product.md`. The data rules themselves stay (what is sent to Gemini, and that nothing is stored or logged); only the line in the UI is gone. Searched `.kiro`, `src` and `server`: no other file asks for such a line.

## 2026-11-29: Thinking "low", one retry only when quick, timings in the log
- **What we saw (James, on the preview):** with `thinkingLevel: "medium"` the real AI works (a good plan and concept) but took 25.1 s; a second prompt hit the 30 s browser limit and showed "That took too long".
- **Choice:** `thinkingLevel: "low"` (Google says low is much improved and fits writing and planning). The concept-first schema stays: the planning shows in the concept. `GEMINI_THINKING` in `server/setup.ts` is the one place to change it (minimal, low, medium, high).
- **Retry:** a plan that disagrees with its concept is asked for a second time only when the first call took under 8 s (`RETRY_WITHIN_MS`); a slower first answer is taken, and the repair stretches the beats to the objects. A second slow call would double the wait.
- **Timings:** every Gemini call logs one line, `[setup] gemini-3.5-flash thinking low 12345 ms finish STOP` (model, thinking level, milliseconds, finish reason; no content), and an error line now includes its milliseconds. Real timings will show in the Vercel logs, so the next change (high or low, 8 s or not) can follow numbers.
- Browser limit stays 30 s, server 27 s, Vercel 35 s.

## 2026-11-29 (evening): Flash Lite with medium thinking, and the model is an environment setting
- **What we saw (James):** our Gemini key is on Google's free tier (billing setup failed with OR_BACR2_59). With `gemini-3.5-flash` and low thinking, 5 calls (4 at once, then 1 alone) all hit our 27 s server limit and returned 504. The Vercel log showed nothing, because the timing line was only written when Gemini answered.
- **Choice:** default `gemini-3.5-flash-lite` with `thinkingLevel: "medium"` (far faster; the concept-first schema keeps the planning). Schema, photo and whole-plan edits stay.
- **Env override:** `SETUP_MODEL` (any `gemini-…` id, lower-cased, checked against `^gemini-[a-z0-9][a-z0-9.-]{1,38}$` because it goes into the request URL) and `SETUP_THINKING` (`minimal`, `low`, `medium`, `high`). Unset or invalid: the defaults. Options: a code change per experiment / environment variables. Chosen: variables, so James can try Flash, Flash Lite and every level in Vercel in a minute. The secrets hook only watches the repository, so a model set in Vercel is not blocked by it.
- **Timeout line:** on a timeout the server writes `[setup] gemini-3.5-flash-lite thinking medium 27000 ms aborted` from `handleSetup` itself (the provider never gets an answer to log, and the function may freeze after the reply). The ms is the server limit, not a measurement.
- Free tier note: free-tier calls are rate limited and slower, which may explain the timeouts as much as the model does. A paid key is the real fix when billing works.

## 2026-11-30: Safer designs are too safe: motion, rhythm and short words (James)
- **What James saw:** on the preview the real AI answers in 5-8 s with a concept and beats, but the designs are safe: little moves, the beats are equal parts, and the seller's sentence is pasted onto the post.
- **Motion:** the prompt now says the hero (the photo, or the main text when there is no photo) must ride a real moving path (line, arc, wave, zigzag, s-curve, circle or spiral) with room to travel, and "point" is only for things that hold still (a price that pops in place, the call-to-action pill). `repairPlan` backs it up: if no object rides a moving path, the hero's path becomes an arc across the frame. Options: reject such a plan and ask again (a second slow call) / repair it in code. Chosen: repair, because a retry doubles the wait. The test is on the path's shape, not its box size, so a later repair step that shrinks the box cannot undo it (the repair stays idempotent). An empty plan is still refused, not repaired.
- **Rhythm:** the prompt says not to cut the video into equal parts: a quick hook (1-1.5 s) for a playful brief and more room for a calm one, a longer hold on the offer, a short call to action. The stand-in designer does the same (hook 17-30% of the length by mood, the offer holds longest, the call to action about 16-20%).
- **Words:** on-post words are short and punchy and never the seller's sentence: "My burgers are $12 each, make the price drop in" gives "Juicy burgers" and "$12 each". Prices, percentages, names and places stay exactly as written. Not enforced in code (the repair cannot know the seller's sentence); the prompt and the stand-in follow it, and the stand-in is tested for it.

## 2026-11-30: The playbook in the prompt, and a concept that says why (James)
- **Choice:** `docs/design/motion-playbook.md` goes into `SYSTEM_PROMPT` as inspiration, not templates: nine path ideas with when they fit, how to think before planning, rhythm and copywriting rules, and the variety rule. The prompt says to mix, bend or invent, and never copy one idea whole. It is condensed (the whole prompt is under 9,000 characters, tested) so answers stay under about 10 s: the extra cost is mostly three short concept lines, not input.
- **Concept:** `personality` (one line about the product), `feeling` (the one feeling), `motionIdea` (which path idea and why it fits this product) come first in the schema, then `idea` and the beats. The plan must follow it. Options for "must follow": check the hero's path shape against the words of the motionIdea / ask the model and trust it. Chosen: the prompt plus a retry when a line is missing (`conceptGaps`), and no word-matching on free text (it would break on any invented idea). The timing already has its own check (`conceptProblems`).
- **Variety:** the server reads the last version's plan from `context` and sends `previousMotion` (its motionIdea, the shape its hero rides, the length of each beat). The prompt says: use a different main path shape and rhythm unless the seller asked to keep the motion. Older plans without the new lines still parse (the three lines are optional in `parsePlan`).
- **Stand-in:** the stand-in designer also picks a path idea from the mood (wave for food, s-curve for calm, a vertical drop for playful, a spiral for a launch, an arc otherwise) and writes the three lines, so it is never one habit for every product. It is still not an AI.
- **Words:** 2-4 short lines like a copywriter; prices, names and dates exact; never the seller's sentence. Only the prompt and the stand-in hold to it (the repair cannot know the seller's words).

## 2026-12-02: AI setup is the next feature, off in this version behind AI_ENABLED (James)
2 Dec: the AI setup is the next feature, so it's off in this version. The code and tests are kept for it, behind AI_ENABLED.
- **Flag:** `aiEnabled()` in `src/config.ts`, true only when `VITE_AI_ENABLED` is the text `true`; default off. Set it in `.env.local` or in Vercel to switch everything back on.
- **Hidden when off:** the prompt box (photo chip, size chip, rotating examples, loader, glow) on the start screen; the result stage there and in the editor; "Edit with AI" in the top bar; "Change it with AI" in the Scene card; the new-scene wave. Nothing calls `/api/setup` (the boxes that make the call are never mounted). The guide slides and the tour never mentioned AI.
- **Start screen without it:** the prompt box held the size choice, so the band now holds one row of size pills (Reel 9:16, Post 4:5, Wide 16:9, Custom size…) under the title (`SizePicker`). Templates and Blank work as before. The band keeps its 276 px, so the start layout maths is unchanged.
- **Kept in place:** `api/setup.js`, `server/`, `src/ai/`, the stage and the prompt box code, and all their tests (they run with the flag forced on in `src/testSetup.ts`; `DM_AI_OFF=1` runs the suite as shipped, where only the tests that look for AI parts fail).
