# 06 AI result (400:14316) and 07 Making version 2 (400:16214), 1440 x 1024

Figma values from `get_design_context` on both frames (30 Nov). Localhost values from getComputedStyle with
`/measure.html?preset=stage` (start screen, "Describe it" with the sneaker sentence, a Reel). 07 adds
`&change=…&path=/?start=1%26guide=0%26apiwait=60000` (dev only: holds the answer to a change). Positions are on the 1440 x
1024 screen. Figma's blur numbers are given as CSS by `get_design_context` (Figma 20 = CSS 10).

## 06 AI result

| Part | Figma | Localhost | Matches |
| --- | --- | --- | --- |
| Scrim | full screen, #120F0F 90%, blur 10 | 1440 x 1024, rgba(18,15,15,.9), blur(10px) | ✅ fixed (was blur 20) |
| Heading | frame at 32, 28 with no content | words for screen readers only (`dm-visually-hidden`) | ✅ fixed (was "Here's your post" shown) |
| Actions | at 1266, 30; gap 10 | 1267, 30, 141 x 40; gap 10 | ✅ (1 px: Figma rounds its x) |
| Use this | #6B3FD8, 18.2 / 11, Semi Bold 14, r 20 | 91 x 39, label 18.1 in, 600 14px/17px, round | ✅ |
| Close | 40 x 40, r 12, white 8%, 14 px x at 13, 13 | 40 x 40, 12 px, rgba(255,255,255,.08), icon 13, 13 | ✅ |
| Result | 393.75 x 700 at 523, 92; r 28; shadow 0 24 60 black 50%; #2A1F19 → #0E0C0B | 394 x 700 at 523, 92; 28 px; same shadow; same gradient | ✅ |
| Controls scrim | bottom 140.6, clear → black 65% | bottom 140, same | ✅ |
| Pause button | 43.75 at 18.75, 640.6 | 44 at 18.8, 640.4 | ✅ fixed (was 19 / 16 from the bottom) |
| Track | 196.9 x 4.69 at 75, 660.2; white 25%; r 3.125 | 196.9 x 4.7 at 75.3, 660.2; same | ✅ fixed (was 201.7 wide, 1 px high) |
| Time | Medium 17.19, white 85%, at 285.9, 653.1 | 500 17.19px/20.8px at 286.2, 653.2 | ✅ fixed (was 17 px, 3 px left) |
| Versions rail | at 443, 92 (80 left of the result), gap 10 | 443, 92; gap 10 | ✅ |
| Tile, showing | 52 x 89, r 10, 2 px #6B3FD8 inside; picture 48 x 85.3 at 2, 2, r 8 | 52 x 89, 10 px, inset 2 px #6B3FD8; 48 x 85 at 2, 2, 8 px | ✅ fixed (ring was drawn outside) |
| Prompt bar | 720 x 120 at 360, 864; r 20; #1C1C1E 86%; blur 15; 1.5 px #B9A4F5 | 720 x 120 at 360, 864; 20 px smoothed; rgba(28,28,30,.86); blur(15px); stroke on the outline | ✅ fixed (was blur 30, also on the start screen) |
| Example words | Regular 15/22, white 45%, at 20.5, 20.5 inside the edge | 400 15px/22px, rgba(255,255,255,.45), 22 from the outer edge | ✅ |
| Example text | "Make it a bit slower" | first of the rotating examples is "Make it a bit slower" | ✅ fixed (was "Make it slower") |
| Photo chip | 32 high, 6 / 10, gap 9.7, photo 20 round, name Medium 13, 12 px x | 32 high, photo at 6, gap 9.73, 20 round, 500 13px, x 10 from the end | ✅ fixed (was 36 high; had no photo and no x on the stage) |
| Size chip | 32 high, 8 / 10, 16 px icon, Medium 13, 12 px chevron | 32 high, the start screen's chip with its chevron; opens the size menu | ✅ fixed (had no chevron) |
| Send | 40 round at 662.5, 66.5 inside the edge, #6B3FD8, glow 0 4 12 #6B40D9 45% | 40 round at 1024, 932 (664 inside); purple 25% until there are words | intended, see VISUAL_CHECK |

## 07 Making version 2

| Part | Figma | Localhost | Matches |
| --- | --- | --- | --- |
| Blur veil | over the result, #140F0D 35%, blur 14 | 394 x 700, rgba(20,15,13,.35), blur(14px) | ✅ fixed (was blur 28) |
| Status pill | at 77, 332 in the result; 16 / 10; gap 12; #1A1717 85%; round | 600, 424 (77, 332 in the result), 250.6 x 46; 0 16; gap 12; same | ✅ fixed (was centred, 5 px right) |
| Pill loader | diamond, 26 | diamond loader 26 | ✅ |
| Pill words | "Drawing version 2" Medium 13 white; line 1 x 14 white 20%; "Cancel" Medium 13 #A8A39E | 500 13px white; 1 x 14 rgba(255,255,255,.2); Cancel 500 13px rgb(168,163,158) | ✅ |
| Use this | opacity 40% | opacity .4, can't be pressed | ✅ |
| Version 1 tile | 1 px white 15% inside, no ring | inset 1 px rgba(255,255,255,.15) | ✅ fixed (kept the purple ring) |
| Making tile | 52 x 89, white 6%, 2 px #6B3FD8, loader 30 at 11, 29 | 52 x 89 at 443, 191; rgba(255,255,255,.06); inset 2 px; loader 30 in the middle | ✅ |
| Typed words | Regular 15/22 white | 400 15px/22px white | ✅ |
| Glow | ai-glow dot wave along the bottom of the bar | voice-glow beam while making (checked in Job A) | ✅ |
| Stop | 40 round, #6B3FD8, glow 0 4 12 #6B40D9 45%; 12 px white square r 3 at 14, 14 | rgb(107,63,216), the same glow; 12 x 12, 3 px, at 14, 14 | ✅ fixed (was the start screen's #1C1530) |

## Shorter window (1430 x 757)

Measured with `w=1430&h=757`: the stage shrinks to 757 / 1024 = 0.739 and never scrolls.

| Part | Localhost | Matches |
| --- | --- | --- |
| Result | 291.3 x 517.5 at 569.4, 68 (centred) | ✅ |
| Rail | 38.4 wide at 510.2 (59 left of the result = 80 x 0.739) | ✅ |
| Prompt bar | 532.3 x 88.7, 29.6 from the bottom | ✅ |
| Use this and x | 23.6 from the right, 22.2 from the top (32 and 30 x 0.739) | ✅ fixed (sat 206 px in from the right, at the corner of the 1440 design) |
