# Visual check against Figma

Rule (steering design.md, "Figma is the source of truth"): every UI value comes from the Figma node, icons are exported from Figma, and every UI task ends with a side-by-side screenshot at 1440 x 1024 and at about 1430 x 757. This file lists what was compared, what was fixed, and every intentional difference.

## Status
- 2026-11-23: values and pictures re-read from Figma and rebuilt (below). The side-by-side screenshots are **not done yet**: the browser tool refuses `localhost:5173` until it is added under Settings -> Browser -> Local preview origins. See "Waiting for".

## Where each value came from
| Part | Figma node |
|---|---|
| Left panel, Tools, Motion Stack rows | 60:5820, 25:1186, 153:5153 |
| Top bar | 26:1194 |
| Bottom bar and web reels | 50:1793 |
| Scene label and scene | 18:3610, 18:3613 (658 x 370 = a 1920 x 1080 scene at 0.3427) |
| Path card | 33:1802 |
| Feel card and feel chip | 88:2375, 88:2523 |
| Pause point card | 137:2578 |
| Motion panel | 33:1888 |
| Danger button | 33:1915 |
All pictures are in `src/editor/assets/figma/` and listed in `src/editor/figma.ts`. `src/editor/figmaValues.test.ts` checks the main numbers in the stylesheet.

## Fixed after James's review (frame 02 and frame 08)
| # | What was wrong | Fix |
|---|---|---|
| 1 | Tool icons were drawn by me | All seven icons (and the icon variants for each active tool) exported from Figma. Chosen tool is the Figma pill: full width, 6px 8px padding, 1px border (Move white and black, Freehand indigo with #4F46E5, Pen #F26B1D with #B45309), 36px rows with 8px gaps, shadow from the button style |
| 2 | Motion Stack rows | Row height 48 (8 + 32 + 8), 16px side padding, 12px gaps, handle dots, the drawing is 116 x 32, a 3px black round line stretched to fill the box, eye icon 20 x 28 from Figma |
| 3 | Top bar | Rebuilt from 26:1194 with exported icons. Undo and Redo keep the #EFE9E1 look when nothing can be undone (only 45% opacity). Export is the Figma indigo button and is not dimmed |
| 4 | Canvas | The scene is white. It is now a Wide (1920 x 1080) scene so it has Figma's 658 x 370 proportions. It never draws larger than that and shrinks to fit between the top bar and the wooden bar. The stage is centred on the page like Figma. Label has the film icon, 12px medium |
| 5 | Right panel | Cards rebuilt from their nodes: 12px padding, 1px #1C1917 border, 20px corners, 12px between cards, titles Inter 800 or 700 at 18px, tiles 66px, slider bar 8px with an 18px knob, Feel tiles, Pause rows and stepper, Motion drawer |
| 6 | Wooden bar | Uses the Figma log, twigs and reel pictures at the Figma positions instead of my downsized textures |

## Intentional differences (the rule asks for each to be listed)
| Where | Figma | Build | Why |
|---|---|---|---|
| Every small control | Drawn 16 to 40px | Drawn at the Figma size, with an invisible click area of at least 44 x 44 around it | Design rule: 44px minimum target. The picture does not change |
| Pause button on the round Play button | Only the Play triangle exists | A white Pause symbol drawn by me (`icons.tsx`) | Nothing to export. **Ask James** whether Figma should get a Pause variant |
| Focus ring | Not designed | White 2px ring with an indigo halo on every control | Design rule: visible focus ring |
| Undo and Redo when disabled | Not designed | Same buttons at 45% opacity | James asked for a subtle disabled look |
| Export, scene picker, Create new scene, shapes, Image and Shape tiles, tile remove marks | Active controls | Look exactly like Figma, say "Coming soon" in a tooltip and do nothing | Out of scope for Spec 2 |
| Pen colour | design.md said #F97316 | Figma's #F26B1D with #B45309 border (design.md updated) | Figma wins |
| Sample scene | Figma shows a sneaker photo, a bat and pumpkins | The dev scene's picture, star and the word SALE | Dev data was the agreed starting point |
| Motion Stack drawings | One fixed squiggle for every row | The real path of each row, stretched to the same 116 x 32 box | The row should show its own path |
| Ghost trail behind moving objects | Faded copies | Not built | Agreed earlier (changes the shared render and export) |
| Right column when a Pause card is open | Fits in 1024 | Scrolls inside the column if the window is too short (757) | No room otherwise |

## Waiting for
- Screenshots at 1440 x 1024 and 1430 x 757 next to the Figma frames 02 and 08. Needs `localhost:5173` added to Settings -> Browser -> Local preview origins (or the command `kirocrew config set dashboard.browser_local_origins '["localhost:5173"]'`). The dev server is already running.
