# 01 Start (Figma 400:12274, 1440 x 831)

Measured 29 Nov with `measure.html?w=1440&h=831&preset=start` (getComputedStyle + getBoundingClientRect). x, y, w, h in CSS px.

| Part | Figma | Localhost | Matches |
| --- | --- | --- | --- |
| Hero band | 40, 126.9, 1360 x 276; 32 px corners, 60% smoothing | 40, 126.9, 1360 x 276; 32 px, smoothed (clip-path) | matches |
| Prompt box | 360, 212.9, 720 x 120; 20 px, 60%; #1C1C1E 86%; blur 30 (CSS 15, as get_design_context gives; fixed 30 Nov); 1.5 px #B9A4F5 inside; shadow 0 12 32 -8 #290A73 35% | 360, 212.9, 720 x 120; 20 px smoothed; rgb(28 28 30 / 86%); blur(15px); stroke and shadow drawn on the outline | matches |
| Words | 382, 234.9; Regular 15/22 | 382, 234.9; 400 15px/22px | matches |
| Chips | 32 high pills, icon side 8, label side 16.4, gap 9.7 | 32 high; padding 7/12 + 1 px edge (= 8 / 13 + icon margin), gap 9.729 | matches |
| "Start with a template" | 218, 434.9, 20 high | 218, 434.9, 20 high | matches |
| Cards | top 495.9, 188 x 222, tile to name 12 | top 495.9, 188 x 222, gap 12 (no longer shrinks) | matches |
| Names | 220, 695.9, 22 high | 220, 695.9, 22 high | matches |
| Continue pill | 943, 421.4, 256.8 x 47; ends 1199.8 | 943.1, 421.4, 255.9 x 47 (text 0.9 narrower in Chrome) | matches (0.9 px text width) |
| Continue button | padding 8 / 16.4, Semi Bold 13 | 32 px pill: 8 / 16.43, 600 13px/16px | matches |
| Tiles | #1C1917, 14 px, 60%, ring 6 px white 5% | fill on smoothed outline, ring SVG 6 px white 5% | matches |
| Tile pictures | Figma stills (motion trail, floor shadow, tag string) | the same PNG stills exported from Figma; hover plays | matches |
