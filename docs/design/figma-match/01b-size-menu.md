# 01b Size menu (Figma 448:11585, menu 449:9269)

Measured 29 Nov with `measure.html?w=1440&h=831&preset=start&click=.dm-describe__chip--size`.

| Part | Figma | Localhost | Matches |
| --- | --- | --- | --- |
| Place | 6 under the chip; x = chip − 4.1 | 6 under the chip; x = chip − 4.1 (`MENU_X`, set after this measure) | matches |
| Panel | 200 wide, 166 high, radius 20 at 60%, padding 6 | 200 x 164.5, 20 px smoothed, 6 | 1.5 px shorter (the line block is 8.5, Figma 9.5) |
| Glass | #3A3A3C 62%, blur 40, 0.5 px white 10% inside, 1 px white 8% top light | rgba(58,58,60,.62), blur(40px), both inset shadows | matches |
| Shadow | #000 40% y16 blur 40 spread −6, and 1 px #000 25% | drawn on the smoothed outline from the CSS | matches |
| Rows | 36 high, r 14, 0 12 0 10, gap 8 | 36, 14 px, 0 12 0 10, 8 | matches |
| Tick column | 14 px, tick only on the current size | 14 px, only the current | matches |
| Label | Regular 14/20 white | 400 14px/20px | matches |
| Shape icon | 16 px white 85% | 16 px | matches |
| Line | 0.5 px white 14%, 12 inset | 0.5 px rgba(255,255,255,.14), 164 wide (12 in) | matches |
| Chip while open | #3A3A3C 94% | rgba(58,58,60,.94) | matches |
| Open | 150 ms fade + 0.96 → 1 from top-left; fade only with reduced motion | the same (on `.dm-sizemenu-at`) | matches |
| Keys | arrows, Enter, Esc back to the chip | the same, tested | matches |
| Hints | none | none | matches |
