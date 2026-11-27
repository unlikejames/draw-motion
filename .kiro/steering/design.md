---
inclusion: fileMatch
fileMatchPattern: "src/{app,editor,ui,templates}/**"
---

# Design rules (from the Figma file "Kiroween", page "Draw Motion -- use this")

Read designs only from the page "Draw Motion -- use this" (renamed by James on 2026-11-25 from "Draw Motion -- Light (haunted)"; node ids are unchanged). Ignore the page "Draw Motion -- Haunted".

Follow the Figma screens 00, 01-03 and 05-11. When unsure, match the closest screen rather than inventing.

## Figma is the source of truth (permanent rule)
Figma file `S7xg55ZnXUHVwIZBs4BHq8` decides how the UI looks. This section outranks everything below it when they disagree.
- Every UI task starts by reading the exact values for each component from its Figma node with `get_design_context` (and `get_screenshot`): sizes, spacing, radius, colours, font size and weight, icons and states. Copy the numbers. Do not guess, round or redraw from memory.
- Icons and images are exported from Figma (`get_design_context` asset URLs or `download_assets`) and saved in `src/editor/assets/`. Never draw a replacement icon by hand.
- Every UI task ends with a side-by-side screenshot check against the Figma frame, at 1440 x 1024 and at a shorter window (about 1430 x 757). Keep going until they match.
- Any intentional difference (for example a larger click area than drawn) is listed in `docs/VISUAL_CHECK.md` with the reason. A difference that is not listed is a bug.
- Where Figma and the rules below disagree, tell James before choosing.

## Look
- Font: Inter only (400, 500, 600, 700, 800). No serif fonts.
- App background: #404040 with the dark graveyard silhouette along the bottom.
- Panels: #1C1917, 20px corners, soft panel shadow. Controls inside panels: #404040.
- Text on dark: #FFFFFF for headings, #A8A29E for secondary text.
- Accent: indigo #6366F1 (selected states, primary buttons, paths). Pressed border #4F46E5.
- Active tool colour: primary purple #6B3FD8 (Figma "Left panel — simplified, dark (25 Nov)" 271:2605). There is no Pen tool.
- Light surfaces where used (canvas, cards): #FFFFFF and #EFE9E1.
- Corners: 12px small controls, 18-20px panels and cards, 24px windows.
- Windows over the dim (Custom size, New scene, Export, the intro guide and any later one) use the shared `.dm-window` look (James, 27 Nov): surface #292524, boxes inside #36312F, a 1 px white 8% border. The editor panels and the small popovers keep #1C1917.

## Layout (editor, desktop 1440 wide)
- Left (Figma "AFTER" 275:21401, 240 wide, padding 12/12/6/12, 14 apart): no "Tools" heading; Move (V) and "Draw a path" (P) as full-width rows with the key letter on the right; a line; "Preset paths" with Line, Arc, Circle and Spiral tiles (45 x 45, names under them, no tooltip (James, 27 Nov), each with its spoken name); a line; then "Paths" (list 230 wide).
- Top centre (Figma 287:4718): undo, redo (default #EFE9E1, hover #A7A19D, pressed #857F7B, black icons, tooltips with shortcuts), a thin line, then the Export button, which opens the Export popover (287:6527). No scene picker in the top bar; switching scenes sits with "Create new scene" at the bottom.
- Centre: the scene canvas with a "Scene 1" label above it.
- Right: one panel about one thing (James, 2026-11-25; Figma page "Right panel — simplification proposal (25 Nov)" 262:598). Path selected: ONE Path panel (name only, Objects, Feel, Speed, then a closed "More options" with Spacing, Smoothness, Direction, Loop, Back and forth, Show line while editing). Object selected: its card (Image, Shape or Text: no size or rotate fields, a "Turn with the path" switch; sizing and turning happen on the scene), with a separate "‹ Path n" button 8 px above it. Cards: "Object cards — simplified, dark (25 Nov)" 269:2428. Nothing selected: the Scene card.
- Bottom centre: crooked wood bar with web reels, "Create new scene" and play.

## Halloween touches (keep them functional, not noisy)
- Spider webs in the start screen's top corners.
- Graveyard silhouette at the bottom of every screen.
- Export rendering shows a bubbling green cauldron while frames render; the glow behind it breathes (2.4 s, James 27 Nov).

## Interaction
- Clicking a template card opens it; hovering plays its motion.
- No hint bars and no floating edit toolbar: paths have no editable points (James, 2026-11-24 and 2026-11-25).
- A new path is selected as soon as it is drawn, and the right panels show it straight away.
- Paths row (271:2637): a 44 x 32 picture of the line in a rounded box, then the name ("Path 1", or the name given by double-clicking it); no list of objects; long names end with "..." on one line, no hover pop-up. The drag dots and the eye show only on hover or keyboard focus; a hidden path stays faded with its closed eye always showing. The selected row has a purple tint and a 1.5 px #8B6CF0 outline. Hiding a path hides its line, markers and objects on the canvas and leaves it out of the export. The eye has an accessible name ("Hide path" / "Show path") and a 44 px click area; keyboard focus shows a ring with :focus-visible only. No paths yet: the ghost sticker card "No paths yet" (273:5764).
- No sub-tool bar (James, 2026-11-25): "Add a pause" is a full-width button under Speed in the Path panel (Figma 278:6218). Pause mode: the button is brand purple #6B3FD8 and reads "Pick a spot on the path"; a faded marker follows the pointer along the path with the hint "Click where the objects should stop for a moment · Esc to cancel".
- Pause points (screen 11): an indigo (#6366F1) marker with pause bars on the path. No text label on the canvas. Clicking a marker opens a small popover under it in one step (276:2511): "Pause here", an "All objects" row ("–" when the times differ; typing gives everyone that time), then one row per object with a small typeable stepper (0 to 600, decimals, 0 s = passes). One object or none: just the single stepper. More than 5 objects scroll. No second view, no back arrow, no "Use the same time for all". No Pause card in the right panel; Escape or a press outside closes the popover. There are no quick-pick buttons. Hovering a marker shows a round x badge at its top right that removes it; clicking a marker only selects it. A selected marker is filled #1E1B4B with no ring (component "Pause point marker" 260:5790). No position text, no Remove link, no stop/pass toggle.
- Danger (from Figma, Image card "Remove from path"): button #FCA5A5 with text #7F1D1D. Not used yet.
- Path lines are indigo (#6366F1), the same as the pause markers: dashed, 1.5 px, no outline, no start dot or end arrow, and only in the scene being edited (James, 2026-11-27). On a background close to that purple the line is white (`pathLineColour`). Lines sit under the objects; the selected path's line comes on top while it is selected (James, 2026-11-27).
- Every control has a visible focus ring. Clickable rows and buttons are at least 24 x 24 px (WCAG 2.2 AA target size); main buttons should be 44 px (James, 2026-11-25). Example: the Export popover's scene rows are 30 px high.
- Respect prefers-reduced-motion for decorative animation (not for the user's own motion preview).
