# 16 Manual controls: Figma 465:11612 against the app (29 Nov)

Measured with `public/measure.html` (`preset=image`, `text`, `picker`) at 1440x1024. The editor runs at zoom 0.9 in this window, so
the measured pixels are divided by 0.9 before they are compared. Figma values come from `get_metadata` and `get_design_context`.

| Part | Figma | App (measured / 0.9) | Matches |
| --- | --- | --- | --- |
| Card width, padding, gap | 320, 12, 16 | 320, 12, 16 | yes |
| Replace image | 120x32, radius 16, white 8%, Medium 13, pad 13/16 | 120x32, 16, white 8%, 500 13px, 13/16 | yes |
| Turn with the path row | 32 high, switch 39x24, no hint | 32 high, no hint | yes |
| On screen head | 20 high, Medium 14 grey, range Semi Bold 13 white | 20, same | yes |
| On-screen track | 296x28, radius 14, #404040 | 296x28, 14, #404040 | yes |
| Visible range | rgba(99,102,241,.35), 1.5px #6366F1 | same | yes |
| Handles | 4x16, radius 2, 5 in from the range edge | 4x16, 2, 5 | yes |
| Scale labels | 16 high, Medium 11 grey | 16, 500 11px | yes |
| Appear / Leave | head 20, segmented 36 high (pad 3, gap 3, radius 48, tabs 30, radius 36), Takes row 32 with a 196 wide control | same (Takes control sits 36 high in a 32 row) | yes |
| Active tab, inactive text | #6366F1, white 75% | same | yes |
| Stepper (pair) | 104x32, buttons 24 radius 12 white 8%, value 52 Semi Bold 13 | 104x32, same | yes |
| Stepper (single) | 112x32 | 112x32 | yes |
| While it moves rows | label, from → to, 10 apart | same | yes |
| Remove from path | 296x40, radius 20, red 12%, #F87171 Semi Bold 14 | 296x40, 20, same | yes |
| Text field | 40 high, radius 12 | 40, 12 | yes |
| Font field | 132x32 | 132x32, radius 16 | yes |
| Style section | 230 high | 230 (after the row fix) | yes |
| Swatches | 24 circles, 6 apart, 144 wide with the rainbow | 24, 6, 144 | yes |
| Rainbow button | 24 circle, 16 dark centre | 24, 16 | yes |
| Picker width, radius | 280, 24 | 280, 24 (smoothed) | yes |
| Picker padding | 13 (12 + 1 edge) | 13 | yes |
| Square | 256x168, radius 14 | 256x168, 14 | yes |
| Hue and opacity | 256x20 box, 12 high track | 256x20, 12 | yes |
| Fields row | eye 36, hex 130, opacity 72, gap 8 | 36, 130, 72, 8 | yes |
| Done | 57x28 | 28 high; width fixed with `.dm-pill.dm-cp__done` | [check] |
| Scene card | 320 wide, Length and Background sections, AI button 296x42 | built from the same parts | not measured live (see below) |

**Not checked:**
- The Scene card live: the agent's browser cannot click away from a selected path, so it was checked by component tests only.
- The picker with recent colours (Figma 422 high): none were stored in the measuring run.
- Side-by-side screenshots at 1440x1024 and 1430x757: the agent's browser does not capture the scaled page, so numbers were used.

**Different on purpose:**
- The Text card has no "Turn with the path" row, as in Figma. Text can no longer be switched to stay upright by hand (QUESTIONS #13).
- The Scene card has no Width and Height (QUESTIONS #12).
- The Image card's hint "Faces the way it moves" is gone, as in Figma.
