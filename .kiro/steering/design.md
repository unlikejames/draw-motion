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
- Any intentional difference (for example the 44px minimum target) is listed in `docs/VISUAL_CHECK.md` with the reason. A difference that is not listed is a bug.
- Where Figma and the rules below disagree, tell James before choosing.

## Look
- Font: Inter only (400, 500, 600, 700, 800). No serif fonts.
- App background: #404040 with the dark graveyard silhouette along the bottom.
- Panels: #1C1917, 20px corners, soft panel shadow. Controls inside panels: #404040.
- Text on dark: #FFFFFF for headings, #A8A29E for secondary text.
- Accent: indigo #6366F1 (selected states, primary buttons, paths). Pressed border #4F46E5.
- Pen tool active colour: Figma accent/pumpkin #F26B1D with a #B45309 border (Tools component set 25:1186). Older notes said #F97316; Figma wins.
- Light surfaces where used (canvas, cards): #FFFFFF and #EFE9E1.
- Corners: 12px small controls, 18-20px panels and cards, 24px windows.

## Layout (editor, desktop 1440 wide)
- Left: Tools panel (Move, Freehand, Pen, shapes) above Motion Stack.
- Top centre: undo, redo (default #EFE9E1, hover #A7A19D, pressed #857F7B, black icons), Export button, scene picker.
- Centre: the scene canvas with a "Scene 1" label above it.
- Right: one panel about one thing (James, 2026-11-25; Figma page "Right panel — simplification proposal (25 Nov)" 262:598). Path selected: ONE Path panel (name only, Objects, Feel, Speed, then a closed "More options" with Spacing, Smoothness, Direction, Loop, Back and forth, Show line while editing). Object selected: its card (Image, Shape or Text: no size or rotate fields, a "Turn with the path" switch; sizing and turning happen on the scene), with a separate "‹ Path n" button 8 px above it. Cards: "Object cards — simplified, dark (25 Nov)" 269:2428. Nothing selected: the Scene card.
- Bottom centre: crooked wood bar with web reels, "Create new scene" and play.

## Halloween touches (keep them functional, not noisy)
- Spider webs in the start screen's top corners.
- Graveyard silhouette at the bottom of every screen.
- Export rendering shows a bubbling green cauldron while frames render.

## Interaction
- Clicking a template card opens it; hovering plays its motion.
- Pen: hint bar under the canvas with shortcuts; floating edit toolbar when editing a path (Corner, Smooth, Add point, Remove point, Close path, Done). This is separate from the sub-tool bar below. "Remove point" is the one label used everywhere.
- A new path is selected as soon as it is drawn, and the right panels show it straight away.
- Motion Stack row: each row has an eye toggle for the layer (Layer = Visible / Hidden). Visible shows an eye icon. Hidden shows an outline "eye-closed" icon (not an eye-slash), and only the little path drawing in the row goes to 15% opacity; the row keeps its normal colour. Hiding hides the whole layer on the canvas (path line, pause markers and the objects on that path) and leaves it out of the export, until it is shown again. The toggle has an accessible name ("Hide path" / "Show path") and a 44px click area. The only outline on a Motion Stack row is the 2px indigo (#6366F1) border on the selected row; keyboard focus shows a ring with `:focus-visible` only, never on a mouse click.
- Sub-tool bar: a small dark pill (#1C1917, 14px corners, panel shadow) floating just above the wooden bottom bar, showing the selected path's sub-tools as icon-and-label buttons. Since 2026-11-25 (James) it holds only Pause point (screen 11, 137:2556); paths have no editable points. The active sub-tool is orange #F97316. Its tooltip, centred above it, shows only on hover or keyboard focus.
- Pause points (screen 11): an indigo (#6366F1) marker with pause bars on the path. No text label on the canvas. Clicking a marker opens a small popover under it (262:4654): "Pause here" with a −/+ seconds stepper whose number is a typeable field (0 to 600, decimals allowed, "sec" after it; Enter or leaving applies it) and "Different time for each object ›", which opens the "Each object" view (263:1973: one small typeable stepper per object, 0 s = passes, "Use the same time for all"). No Pause card in the right panel; Escape or a press outside closes the popover. There are no quick-pick buttons. Hovering a marker shows a round x badge at its top right that removes it; clicking a marker only selects it. A selected marker is filled #1E1B4B with no ring (component "Pause point marker" 260:5790). No position text, no Remove link, no stop/pass toggle.
- Danger (from Figma, Image card "Remove from path"): button #FCA5A5 with text #7F1D1D. Not used yet.
- Path lines are indigo (#6366F1), the same as the pause markers.
- Every control has a visible focus ring and a 44px minimum target.
- Respect prefers-reduced-motion for decorative animation (not for the user's own motion preview).
