# 02 Typed (Figma 400:12689) and 02b Long prompt (Figma 414:11894)

Checked 29 Nov with `measure.html?preset=start&type=…` and the DescribeBox tests (getComputedStyle-free CSS checks).

| Part | Figma | Localhost | Matches |
| --- | --- | --- | --- |
| Box | 720 x 120, never grows | 720 x 120; the field is a fixed 44 px area | matches |
| Words | Regular 15/22 white | 400 15px/22px | matches |
| Send ready | #6B3FD8 + glow #6B40D9 45% y4 blur12 | the same | matches |
| Counter | none | none; limit 600 characters | matches |
| Long text | the end and the caret stay in view; thumb 4 px white 35%, track white 6%, r 2 | scrolls to the end while typing at the end; 4 px thumb rgb(255 255 255 / 35%) | matches |
| Focus | no outline, ring or glow | none on the box; buttons keep :focus-visible rings | matches |
| Privacy line, Try chips | none | none | matches |
