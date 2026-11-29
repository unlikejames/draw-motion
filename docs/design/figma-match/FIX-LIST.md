# Figma → localhost fix list (29 Nov, 01:10)

Source of truth: Figma file S7xg55ZnXUHVwIZBs4BHq8, page "Draw Motion — Apple look (28 Nov)" (391:9344).
Each line: what Figma has → what localhost has now. Tick a line only after measuring it with getComputedStyle.
The editor applies zoom 0.9 on short windows: compare CSS values, not on-screen pixels.

## 0. Everywhere
- [ ] Corner smoothing. Figma uses radius + 60% corner smoothing (Figma squircle) on the banner, prompt box, template tiles, mockups, thumbnails, windows, panels and menu. Localhost uses `corner-shape: superellipse(2)` on the same radius, which makes the corners tighter and squarer than Figma (compare 400:12493 with the prompt box at the same zoom). Fix: generate the exact Figma shape with `figma-squircle` (MIT, npm) `getSvgPath({ width, height, cornerRadius, cornerSmoothing: 0.6 })`, apply it as `clip-path: path(...)` (update with a ResizeObserver), draw the stroke with an SVG overlay using the same path, and put drop shadows on a wrapper with `filter: drop-shadow(...)` so they follow the shape. Pills (radius = height / 2) stay plain `border-radius`. Remove `corner-shape` everywhere.
- [ ] Pill buttons and chips: one shared `.dm-pill` class with Haz's optical recipe (icon concentric with the round end; label at an end gets r × (1 − π/4) × r / pill back; gap max(py, px − (1lh − 1cap)/2)). Example: 32px chip with 16px icon → 8 on the icon side, 16.4 on the label side, gap 9.7. Replaces the old "4px extra on the right" rule. Unit test for a 32px and a 48px pill. Chips are still `0 14 0 10`, gap 6.

## 01 Start (400:12274)
- [x] Tile ring: 0 0 0 6px white 5% on the tile only (fixed).
- [x] Prompt box shadow: #290A73 35%, y12, blur 32, spread −8 (fixed).
- [ ] Card gap between tile and name: 12 → now 7.9 (card 188×222 → now 218 tall).
- [ ] "Start with a template" to the cards: 41px below the heading → now 31.
- [ ] Continue pill: its right edge 27px inside the cards' right edge (x1195 vs 1222) → now flush.
- [ ] Template pictures: Price-tag drop (stacked tags on the string) and Product reveal (floor shadow under the shoe) as in Figma.

## 01b Size menu (448:11585, menu 449:9269) — new
- [ ] Glass panel #3A3A3C 62%, backdrop blur 40, 0.5px inside edge white 10%, 1px inner top highlight white 8%, shadow #000 40% y16 blur 40 spread −6 + 1px #000 25% outline; radius 20 (+60% smoothing), padding 6, width 200; 6px below the chip, left-aligned; floats above everything (portal).
- [ ] Rows 36px, radius 14, padding 0 12 0 10, gap 8: 14px tick column (tick on current size only), label Regular 14/20 white, shape icon 16px white 85% on the right. No hint text.
- [ ] Hover / focus: white 10% fill. Separator 0.5px white 14%, 12px inset, 4px above and below. "Custom size…" with + icon.
- [ ] Chip fill #3A3A3C 94% while open. Open: opacity 0→1, scale 0.96→1 from top-left, 150ms ease-out; fade only with reduced motion. Arrows, Enter, Esc (focus back to chip).

## 02 / 02b Prompt
- [x] Send button ready state: #6B3FD8 + glow #6B40D9 45% y4 blur 12 (matches).
- [ ] No character counter in the box ("260/200" shows now). If a limit is needed, at least 600 characters; note in DECISIONS.
- [ ] Long text: keep the end of the text and the caret in view; scrollbar track white 6%, thumb white 35%, 4px wide, radius 2.
- [ ] No extra outline/ring/glow when the box is clicked or focused.

## 04 Custom size window (400:13539)
- [ ] Window fill #26221F (now #292524), radius 38 (now 20), padding 31/21/21/21 (now 24), height 409, shadow #000 50% y20 blur 48 (now #101828 10% y20 blur 40 −8).
- [ ] Inputs fill #2E2A25 (now #36312F), radius 23 (now 10), padding 11/14. Live preview fill #2E2A25.
- [ ] Cancel / Use this size: 48px pills (now 42, radius 10), Medium 15 (now Semi Bold). Cancel fill white 10% (now #36312F).

## 05 Intro guide (400:13915)
- [ ] Window fill #1C1917 (now #292524), radius 28 (now 20), shadow #000 50% y20 blur 48.
- [ ] Dim black 70% + background blur 8 (now 6).
- [ ] Skip / Next pills, radius 20 (now 10).

## 08 Editor (400:18125) and 10 / 11
- [ ] Left panel (419:12334 / 417:11917): inner panel radius 28 (now 20/20/16/16), padding 12, gap 20 (now 14), no dividers.
- [ ] Move/Draw: one segmented track 216×40, white 6%, radius 20, padding 3, gap 3; segments 104×34, radius 17, Medium 13, 18px icons, active #6B3FD8 (now two full-width rows, radius 10, Medium 15, V/P letters).
- [ ] "Preset paths" Semi Bold 12 #A8A29E (now Regular). Preset tiles 45×45 (now 41), radius 10, gap 12; labels Medium 11.
- [ ] Path rows 48px, radius 12, padding 0 8 0 6, gap 8; thumbnail 44×32 radius 8; name Medium 13 (now 14); selected #6B3FD8 at 32%; drag dots and eye on hover/focus; closed eye on hidden paths.
- [ ] Top bar: radius 20 left / 28 right (now 20), padding 8/10, gap 16. Export 42px pill (now radius 10).
- [ ] Right panel: radius 28, padding 12, gap 16 (now 12). Add a pause 40px pill (now radius 10). Remove "Spacing, smoothness, direction, loop" under More options.
- [ ] Create new scene button radius 22 (now 10), keep its shadows.
- [ ] Ghost guide (11) spotlights the Draw segment; copy: Pick "Draw", then drag on the scene. Your product will follow the line you draw.

## 12 New scene window (400:25875)
- [ ] Window fill #1C1917 (now #292524), radius 28 (now 24). Scrim #1C1917 35% + blur 20 (now black 70%, blur 6).
- [ ] Size switch: track #404040 radius 48 padding 3 gap 3; segments 30 tall, radius 36, padding 0 12, Medium 13/20 (now radius 12 / 9, padding 8 16, Semi Bold 14).
- [ ] "+ Custom size" 32px, radius 16, dashed 1px #44403C.
- [ ] Tiles 136×136, radius 10, white 6% fill, 0.72px white 8% stroke, 6px white 5% ring (now radius 14, no ring); selected 2px #6B6BF5.
- [ ] Detail column #292524, padding 20, gap 24. Scene name input 39 tall, radius 20 (now 10), fill #292524 (now #36312F), 1px #44403C.
- [ ] Cancel / Create scene 48px pills (now radius 12), Medium 15/24 (now Semi Bold 16). Cancel #404040.

## 13 Export done (400:27966)
- [ ] Window #292524 radius 38, shadow #000 50% y24 blur 60; video column #1C1917 padding 20; details padding 31/21/21.
- [ ] Title Medium 24/39, letter spacing −0.7%, one line with "…".
- [ ] Spec sheet radius 24, white 4%, 1px #EBEBEB 10%, padding 1 14; rows 44, 1px #EBEBEB 5% dividers; label Regular 14/17 #A8A29E, value Medium 14/17 #F5F5F4.
- [ ] Download MP4 48px pill #6B3FD8 Medium 15; close 28×28 radius 8 #36312F.

## AI effects
- [x] voice-glow in the prompt box (code matches the reference).
- [x] Diamond loader in the status chip (code matches).
- [ ] distortion-waves wired to Create scene (type center, palette from the README, crossfade fallback, reduced motion).
- [ ] Live screenshots of all three in docs/design/figma-match/ai-effects.md.

## Not measured live yet (measure the same way)
- [ ] 03 Setting up (400:13104), 10 Scenes (400:21970), 11 Ghost guide (400:23896). 06/07 are Job B.

## Copy and content
- [ ] No ₦ / jollof / Ankara in tests either (api/setup.test.ts still has them). ₦ stays only in price detection.
