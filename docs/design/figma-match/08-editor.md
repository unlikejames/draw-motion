# 08 Editor (Figma 400:18125, 1440 x 1024)

Measured 29 Nov with `measure.html?w=1440&h=1024&preset=editor&path=/?sample=1%26guide=0`. The editor draws its chrome at
`--dm-ui-scale` 0.9 on this window, so the boxes read 0.9 x Figma; the CSS values are compared.

| Part | Figma | Localhost (CSS) | Matches |
| --- | --- | --- | --- |
| Left tab | 240 wide, #565252, 28 px, 60%, no shadow | 240, #565252 on a smoothed layer, 28 px, no shadow | matches |
| Left panel | padding 12, gap 20, 28 px, #1C1917 | padding 12, gap 20, 28 px smoothed | matches |
| Move / Draw | track 216 x 40, white 6%, r 20, inset 3, gap 3; segments 34 high, Medium 13, 18 px icons, active #6B3FD8 | track 40 high, rgba(255,255,255,.06), 3 / 3; segments 34 high .dm-pill (9 / 13 + icon margin), 500 13px/16px, #6B3FD8 | matches |
| Preset paths label | Semi Bold 12 #A8A29E | 600 12px/15px rgb(168 162 158) | matches |
| Preset tiles | 45 x 45, r 10, gap 12; names Medium 11 | 45 x 45, 10 px, gap 12; 500 11px | matches |
| Paths header | "Paths" Bold 16 + count Medium 13 #A8A29E, gap 6 | the same | matches |
| Path row | 48 high, r 12, 0 8 0 6, gap 8; thumb 44 x 32 r 8; name Medium 13; objects Medium 12 #A8A29E; selected #6B3FD8 32% | 48, 12 px, 0 8 0 6, 8; 44 x 32 r 8; 500 13px; 500 12px/15px muted; rgba(107,63,216,.32) | matches |
| Top bar | 20 / 28 / 28 / 20, 60%, padding 8 10, gap 16, #1C1917, no shadow | same radii (smoothed layer), 8px 10px, 16px | matches; top 10 not 15 (edge rule), see VISUAL_CHECK |
| Undo / Redo | 40 x 40, r 12, #EFE9E1 | 40 x 40, 12 px, #EFE9E1 | matches |
| Edit with AI (400:19832, 30 Nov) | 42 high, #36312F, 1 px #9E80FF 60% border, padding 6 / 13 / 22.5, gap 10.5, 16 px sparkle, Medium 18/28 white, the button shadow | 42 high (37.8 at 0.9), #36312F, 1 px edge, icon 14 and words end 23.5 from the edge (border plus padding), gap 10.54, 16 px, 500 18px/28px, same shadow; 160.3 wide | ✅ fixed (was 13 / 22.6 from the edge); Figma's frame is 162 wide, the 1.7 px is the word width in the browser's Inter |
| Edit with AI hover | none drawn | #3C3835 (the editor's hover grey) | intended, see VISUAL_CHECK |
| Export | 42 pill, 9 / 22.5, gap 10.5, Medium 18/28, #6366F1, 1 px #4F46E5 | 42 .dm-pill: 7 / 18 + icon margin, gap 10.54, 500 18px/28px, inset 1 px edge | matches |
| Path panel | 320 wide, r 28, 60%, padding 12, gap 16, no shadow | 320, 28 px smoothed, 12, 16 | matches |
| Add a pause | 296 x 40 pill, 9 / 18.3, gap 11.5, Semi Bold 14, #404040 | 40 .dm-pill, icon 9, label 18.29, gap 11.5, 600 14px/17px, #404040 | matches |
| More options | "More options" Semi Bold 14 (Figma still has a second line) | one line (James removed the second line as filler) | intended, listed in VISUAL_CHECK |
| Create new scene | 204.7 x 44, r 22, 10 / 20.7, gap 10, #EFE9E1, 1 px #C9BBA8 | 44 .dm-pill, 10 / 20.72 with the edge, gap 10 | matches |
