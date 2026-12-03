# AI effects reference (approved 28 Nov)

Reference only: a stand-alone demo of the approved AI effects. Do not import these files into the app; rebuild them as real components.

Live demo: private (the code below shows how each effect works).

- `demo-app.jsx`: React code for the demo (prompt-box glow, diamond loader, distortion waves).
- `demo-index.html`: the demo's CSS (the bundled script is left out).

## 1. Prompt-box glow (while the AI works)
- Library: `voice-glow` (MIT, Jakub Antalik, libraries.dev/voice). Its own `dither` look and its own default `colorful` palette. Do not pass custom colours.
- No microphone. Drive it with `level` (a getter that breathes, see `level()` in demo-app.jsx) and `motion` (a getter).
- `motion` keeps `gather: 0` always (gather > 0 makes the beam lean forward with a heavy head, which we don't want). `offset = -cos(PI * t / 6.5)`: it creeps left to right, eases to a stop, then creeps back right to left. One crossing ≈ 6.5 s.
- Layering: the box's colour, stroke and shadow sit on the VoiceBeam host. The box's content (text, chips, buttons) sits at z-index 5, above the beam (the library draws at z-index 4). The pixels and glow must pass behind the chips.
- Reduced motion: the library falls back on its own; also stop the sweep (offset 0).

## 2. Diamond AI loader (replaces every spinner where the AI works)
- Canvas, 7×7 dot grid masked to a diamond (|x-3|+|y-3| <= 3). The square is turned 45°.
- A head rides an S path through the diamond, ~10 cells per second, with a trail of 6 cells behind it.
- Colours: head #FFFFFF with a #E6DAFF glow; next cells #FF9CF8 (#F07CFF glow), then rgba(176,140,255) (#9B6BFF glow); resting dots rgba(130,95,240,0.40). Lit dots are drawn twice for bloom. There's a soft violet haze behind the head.
- Rounded-square dots, 78% of the cell. The text next to it shimmers (white → #D9CCFF → white sweep, 2.2 s).
- Figma component: "AI loader / dot path" (390:9002).

## 3. Distortion waves
- Library: `distortion-waves` (MIT, Jakub Antalik, libraries.dev/waves). `type="vertical"` for a new AI version arriving; `type="center"` when a new scene is created.
- Palette: colors [[185,164,245],[107,63,216],[201,59,214],[240,122,40],[232,91,180],[139,108,240],[245,160,74]], ahead [232,91,180], behind [139,108,240].
- Uses WebGL2. It falls back to a crossfade without WebGL2 and under reduced motion.

Credit Jakub Antalik / libraries.dev in the README (both libraries are MIT).
