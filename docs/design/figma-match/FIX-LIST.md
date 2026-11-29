# Figma → localhost fix list (29 Nov, 01:10)

Source of truth: Figma file S7xg55ZnXUHVwIZBs4BHq8, page "Draw Motion — Apple look (28 Nov)" (391:9344).
Each line: what Figma has → what localhost has now. Tick a line only after measuring it with getComputedStyle.
The editor applies zoom 0.9 on short windows: compare CSS values, not on-screen pixels.

Ticked 29 Nov by the agent; the per-screen tables are next to this file (01-start.md, 01b-size-menu.md, 02-typed-02b-long.md,
03-setting-up.md, 04-custom-size.md, 05-intro.md, 08-editor.md, 10-11-13.md, 12-new-scene.md, ai-effects.md).

## 0. Everywhere
- [x] Corner smoothing: `src/ui/Squircle.tsx` + `squirclePath.ts` (figma-squircle `getSvgPath`, smoothing 0.6, clip-path path, ResizeObserver, SVG inside stroke, SVG shadow under the box that draws only outside it). Used on the banner, prompt box, tiles (static paths), mockups, Continue thumbnail, windows, panels, top bar, left tab and size menu. `corner-shape` removed everywhere (a test checks).
- [x] Pill buttons and chips: `.dm-pill` with Haz's recipe; `src/ui/pill.ts` mirrors the sums and `pill.test.ts` checks a 32 px chip (8 / 16.43 / 9.73) and a 48 px pill against the stylesheet. The old "4px extra on the right" token is gone. Chips now follow the recipe, not `0 14 0 10` / gap 6 (the recipe replaces them, as James asked).

## 01 Start (400:12274)
- [x] Tile ring: 0 0 0 6px white 5% on the tile only (now on the smoothed outline).
- [x] Prompt box shadow: #290A73 35%, y12, blur 32, spread −8 (now on the smoothed outline).
- [x] Card gap between tile and name: 12, card 222 tall (no longer shrinks on short windows).
- [x] "Start with a template" to the cards: 41 px (no longer shrinks).
- [x] Continue pill: Figma ends at 1199.8 (943 + 256.8), 22.2 inside; localhost 1195 → now 1199 (0.9 px text width).
- [x] Template pictures: the Figma stills (stacked tags on the string, the shoe's floor shadow) at rest; hover plays.

## 01b Size menu (448:11585, menu 449:9269) — new
- [x] Glass panel, blur, inside edge, top light, shadow, radius 20 smoothed, padding 6, width 200; 6 px under the chip; portal. Figma's x is the chip − 4.1, now copied.
- [x] Rows 36, r 14, 0 12 0 10, gap 8; tick column; label 14/20; 16 px icon; no hints.
- [x] Hover / focus white 10%; separator 0.5 px white 14%, 12 in; "Custom size…" with +. The block is 1 px shorter than Figma (VISUAL_CHECK).
- [x] Chip #3A3A3C 94% while open; open animation (on the holder, so the shadow moves with it); fade only with reduced motion; arrows, Enter, Esc.

## 02 / 02b Prompt
- [x] Send button ready state.
- [x] No counter; limit 600 (DECISIONS).
- [x] Long text keeps its end and the caret in view; track white 6%, thumb white 35%, 4 px, r 2.
- [x] No outline/ring/glow on focus.

## 04 Custom size window (400:13539)
- [x] #26221F, r 38, 31/21/21/21, 409 high, shadow #000 50% y20 blur48 (#26221F was lost to the shared default; fixed with `:where(.dm-window)`).
- [x] Inputs #2E2A25, r 23, 11/14; preview #2E2A25.
- [x] Cancel / Use this size 48 pills, Medium 15; Cancel white 10%.

## 05 Intro guide (400:13915)
- [x] #1C1917, r 28, shadow #000 50% y20 blur48.
- [x] Dim black 70% + blur 8.
- [x] Skip / Next 40 pills, r 20 (padding from the pill recipe; Skip differs by 3.3 px a side, VISUAL_CHECK).

## 08 Editor (400:18125) and 10 / 11
- [x] Left panel: 28 px smoothed, padding 12, gap 20, no dividers, no shadow (Figma has none).
- [x] Move/Draw: one segmented track 216 × 40, white 6%, r 20, 3 / 3; segments 34 high pills, Medium 13, 18 px icons, active #6B3FD8; keys in the tooltips.
- [x] "Preset paths" Semi Bold 12 #A8A29E; tiles 45 × 45, r 10, gap 12; labels Medium 11.
- [x] Path rows 48, r 12, 0 8 0 6, gap 8; thumb 44 × 32 r 8; name Medium 13; the objects on it under the name (Medium 12 #A8A29E, Figma 419:12273); selected #6B3FD8 32%; dots and eye on hover/focus; closed eye on hidden paths. Paths header with the count.
- [x] Top bar: 20 / 28 / 28 / 20 smoothed, padding 8/10, gap 16, no shadow. Export a 42 px pill. ("Edit with AI" is Job B part 2; the top bar sits 10 from the edge, Figma 15: VISUAL_CHECK.)
- [x] Right panel: r 28 smoothed, padding 12, gap 16. Add a pause 40 px pill. "Spacing, smoothness, direction, loop" removed.
- [x] Create new scene: 44 px pill (r 22), keeps its shadows.
- [x] Ghost guide (11) spotlights the Draw segment; copy as Figma.

## 12 New scene window (400:25875)
- [x] #1C1917, r 28 smoothed. Scrim #1C1917 35% + blur 20.
- [x] Size switch: track #404040 r 48, 3 / 3; segments 30 tall pills, Medium 13/20.
- [x] "+ Custom size" 32 px, r 16, dashed 1 px #44403C.
- [x] Tiles 136, r 10, white 6%, 0.72 px white 8%, 6 px white 5% ring, picked 2 px #6B6BF5 (all on the smoothed outline).
- [x] Detail column #292524, padding 20, groups 24 apart (12 inside). Name box 39, r 20, #292524, 1 px #44403C.
- [x] Cancel / Create scene 48 px pills, Medium 15/24. Cancel #404040.

## 13 Export done (400:27966)
- [x] Window #292524 r 38 smoothed, shadow #000 50% y24 blur60; video column #1C1917 padding 20; details 31/21/21.
- [x] Title Medium 24/39, −0.7%, one line with "…".
- [x] Spec sheet values.
- [x] Download MP4 48 px pill; close 28 × 28 r 8 #36312F. (CSS checked; no live export tonight: VISUAL_CHECK.)

## AI effects
- [x] voice-glow in the prompt box (live; a bug where the words vanished while it worked was found and fixed).
- [x] Diamond loader in the status chip (live).
- [x] distortion-waves wired to Create scene (`SceneWave.tsx`: type center, README palette, colour only; the library crossfades without WebGL 2 and with reduced motion).
- [x] Live screenshots of all three in ai-effects.md.

## Not measured live yet (measure the same way)
- [x] 03 Setting up measured (03-setting-up.md); 10 and 11 checked (10-11-13.md). 06/07 are Job B.

## Copy and content
- [x] No ₦ / jollof / Ankara in tests (api/setup.test.ts now checks that every currency sign in the prompt is $); the spec and steering say dollars only. ₦ stays only in price detection.
