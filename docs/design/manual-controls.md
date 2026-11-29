# Manual controls — spec (Figma board "16 Manual controls", node 465:11612)

Figma: https://www.figma.com/design/S7xg55ZnXUHVwIZBs4BHq8/Kiroween?node-id=465-11612
Colour picker popover: node 469:9272 on the same board.

Goal: every value the AI sets can be changed by hand. Each change is one undo step, and the export matches the preview exactly.

## Shared look (same as the existing left panel)
- Panel: fill #1C1917, radius 28, corner smoothing 0.6 (use the existing Squircle), padding 12/12/16/12, gap 16, width 320.
- Section label: Inter Medium 14, #A8A29E. Row = label left, control right (space-between), 32 high.
- Segmented control: track #404040, radius 48, padding 3; active segment #6366F1, white text; inactive #D6D3D1. Every pill follows the shared .dm-pill recipe.
- Stepper: #404040, radius 16, "−  value  +", value Inter Semi Bold 14 white, centred, 44 wide.
- Toggle: the existing one.
- Swatch: 24 circle, 1px rgba(255,255,255,.12) ring; the selected swatch gets a 2px #FAFAF9 outside ring.

## 1. Image object card (example "Sneaker")
Top to bottom:
1. Title (object name), Replace image, "Turn with the path" toggle — as now.
2. **On screen**: label left, "0.4s – 2.6s" right. Bar = track #404040 radius 16, 28 high, the whole scene length. The visible range is #6366F1 at 45% with a 2px #6366F1 border and two white grab handles (4×16, radius 2). The playhead is a 2px white line. Under it: 0s, the middle, the end (Inter 11, #A8A29E). Drag the bar or a handle → startAt / endAt, snapping to 0.1 s; minimum range 0.3 s.
3. **Appear**: None / Fade / Pop / Wipe → enter. **Takes**: Quick 0.2 s / Smooth 0.4 s / Slow 0.8 s → enterDuration.
4. **Leave**: Stays / Fade / Pop / Wipe → exit ("Stays" = none, the item stays until the end). **Takes** as above → exitDuration. Hide Takes when None / Stays is picked.
   - Wipe: keep the direction the AI chose (wipe-left or wipe-up); if it had none, use wipe-left.
   - Takes shows the nearest of the three when the AI's value is something else (for example 0.35 → Smooth). Only change the value when the person taps.
5. **While it moves**: Size "80% → 120%" (two steppers, 5% steps, 10–300%) → scaleFrom / scaleTo. Opacity "100% → 100%" (two steppers, 5% steps, 0–100%) → opacityFrom / opacityTo.
6. "Remove from path" (as now).

## 2. Text object card (example "20% OFF")
1. Title, then the text field (#404040, radius 16, 44 high).
2. **Style**
   - Font: pill showing the font name with a small chevron. Opens the same Apple-style menu as the size menu (no hint text). Fonts: the ones the app already bundles.
   - Size: stepper in **normal font sizes** (for example 48), 1 step = 2, 12–200. It is the size at the scene's export size. If the engine stores size as a share of the frame, convert for display only.
   - Weight: Regular / Bold / Black (400 / 700 / 900). The AI plan's weights become these three too.
   - Colour: 4 swatches (#FFFFFF, #17121F, #FACC15, #6B3FD8; the current colour is selected), then the rainbow "+" button: a 24 circle with an angular rainbow (red→yellow→green→cyan→blue→magenta→red), a 16 dark #1C1917 centre and a white "+". It opens the colour picker (section 4).
   - Align: Left / Centre / Right.
   - **No Capitals/uppercase option.** People type capitals themselves. Remove `uppercase` from the text style and the AI plan too; the AI writes the words in capitals if it wants them.
3. On screen, Appear, Leave — the same as the image card (no "While it moves" for text in this version).
4. Remove from path.

## 3. Scene card (shows when nothing is selected)
- Title "Scene 1".
- Length: "Plays for" stepper 6.0 s (0.5 s steps, 3–10 s) → scene duration. Loop toggle.
- Background: Colour / Gradient segmented. Colours: one swatch, or two swatches with a small → for a gradient; tapping a swatch opens the colour picker. Angle stepper 180° (15° steps, 0–345).
- "Change it with AI" button (outline pill, 1px #6366F1, sparkle icon): opens Edit with AI for this scene.
- If text no longer reads on the new background (the plan's contrast check), show nothing scary — just keep the text colour the person chose. No auto-change after a manual pick.

## 4. Colour picker popover (node 469:9272)
- 280 wide, fill #292524, radius 24, smoothing 0.6, 1px white 8% inside stroke, shadow 0 16 40 rgba(0,0,0,.45), padding 12, gap 14.
- Header: "Text colour" (or "Background colour"), Inter Semi Bold 15 white; "Done" pill on the right.
- Saturation/brightness square 256×168, radius 14 (smoothing 0.6), knob 20 circle with 3px white ring and the colour inside.
- Hue slider 256×12 radius 6, rainbow; knob 20.
- Opacity slider 256×12, transparent → colour; knob 20.
- Row: eyedropper button 36 (picks a colour from the photo / canvas; hide it where the browser has no EyeDropper), hex field (grows, "#6B3FD8"), opacity field 72 ("100%").
- "Recent" label and up to 6 recent colours.
- Live preview while dragging; the whole drag is ONE undo step (commit on release / Done).
- Esc or clicking outside closes it; Done closes it.

## Rules
- Every control writes the same fields the AI plan writes, so the AI and the person share one model.
- One undo step per change (a drag is one step).
- Preview and MP4/GIF export stay frame-exact: extend the export check with one scene changed by hand (appear, leave, size, opacity, text style and a custom gradient), 4 matching frame pairs.
- Keyboard: every control reachable by Tab; steppers take arrow keys; segmented controls are radio groups.
- Measure against Figma afterwards and add a table to docs/design/figma-match/16-manual-controls.md.
