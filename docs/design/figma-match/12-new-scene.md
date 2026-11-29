# 12 New scene (Figma 400:25875)

Measured 29 Nov: `measure.html?w=1440&h=1024&preset=editor&path=/?sample=1%26guide=0&click=.dm-new-scene`. The window is
drawn at the editor's UI scale (0.9 here), so boxes read 0.9 x Figma; the CSS values are compared.

| Part | Figma | Localhost (CSS) | Matches |
| --- | --- | --- | --- |
| Scrim | #1C1917 35% + blur 20 | rgba(28,25,23,.35), blur(20px) | matches |
| Window | #1C1917, 28 px at 60% | rgb(28 25 23), 28 px smoothed | matches |
| Size switch | track #404040, r 48, padding 3, gap 3; segments 30 high, Medium 13/20 | #404040, 48, 3, 3; 30 high .dm-pill (5 / 13 + label margin), 500 13px/20px | matches |
| + Custom size | 32 high, r 16, dashed 1 px #44403C | 32, 16, dashed #44403C | matches |
| Tiles | 136 x 136, r 10, white 6%, 0.72 px white 8%, 6 px white 5% ring; picked 2 px #6B6BF5 | the 188 tile at zoom 136/188: 14 px (10 at 136) smoothed, white 6%, edge 1 px (0.72 at 136), ring 8.29 (6 at 136), picked 2.76 (2 at 136) | matches |
| Detail column | #292524, padding 20; two groups 24 apart, 12 inside each | #292524, 20; 12 apart, 24 between the size line and the name (margin 12) | matches |
| Name box | 39 high, r 20, #292524, 1 px #44403C | 39, 20, #292524, 1 px #44403C | matches |
| Cancel / Create scene | 48 pills, Medium 15/24; Cancel #404040; Create #6366F1 + 1 px #4F46E5 | 48 .dm-pill, 500 15px/24px, #404040 / #6366F1 with the edge | matches |
| Removed text | | no "Best for…" line, no template description | matches (James, 28 Nov) |
| Close x | visible | visible, 16 px | matches |
