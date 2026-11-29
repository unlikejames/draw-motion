# AI effects, checked live (29 Nov)

Reference: `docs/design/ai-effects-reference/README.md`. Libraries by Jakub Antalik / libraries.dev (MIT).
Checked in the agent's Chrome on `localhost:5173`, window 1280 wide.

| Effect | Where | How it was opened | Result | Picture |
| --- | --- | --- | --- | --- |
| voice-glow, `look="dither"`, dark theme, its own colours, `gather 0`, offset `-cos(πt/6.5)` | the prompt box while the AI works | `/?start=1&ai=hold&guide=0`, typed the sneaker example, Enter | matches: the dithered beam runs along the bottom, behind the chips and the Stop button (content at z 5); clipped to the smoothed 20 px outline | ![glow](ai-effects/glow-setting-up.png) |
| Diamond loader + shimmering words | the status chip ("Reading your words…") | same | matches: the 7 x 7 diamond with the bright head and pink trail; the words shimmer | ![loader](ai-effects/diamond-loader.png) |
| distortion-waves, `type="center"`, README palette, colour only | over a new scene after "Create scene" | `/?sample=1&guide=0&wave=0.2` (dev only: holds the wave at 20% of its run) | matches: the colour ring sits on the scene's edges and clears in the middle | ![wave](ai-effects/wave-center.png) |

Notes
- The wave plays once each time the number of scenes goes up (`SceneWave.tsx`); switching scenes plays nothing.
- Reduced motion: voice-glow falls back by itself and the beam stops creeping (offset 0); the shimmer stops; distortion-waves crossfades (`reducedMotion="system"`), and it also crossfades without WebGL 2.
- Bug found and fixed in this check: after the box moved into `<Squircle>`, voice-glow's own sheet made the beam host `position: relative` with no height, so the words and chips vanished while it worked. `.dm-describe__beam` now has width and height 100%, with a test.
- Job B: the diamond loader goes in the "Drawing version 2 · Cancel" pill and the loading thumbnail, and `type="vertical"` reveals each new version.

## The stage's wave, checked live (29 Nov)

| Effect | Where | How it was opened | Result |
| --- | --- | --- | --- |
| distortion-waves, `type="vertical"`, README palette | over the result as version 2 arrives | `/measure.html?preset=stage&until=.dm-rstage__wave&type=…&send=1&change=Make it a bit slower&path=/?start=1%26guide=0%26apiwait=2000` | runs: its WebGL canvas covered the result exactly (394 x 700 at 523, 92), and it cleared itself 6.3 s later (`onFinish`); version 2's tile then had the ring |

- No frames saved. The agent's browser returned stale or timed-out screenshots for this page (the held wave, `?stagewave=0.3`, timed out every capture; live captures showed a frame from before the change). The wave was checked by reading the page, not by eye. Listed in VISUAL_CHECK.
- Dev only: `?stagewave=0.3` holds the stage wave at 30% of its run (like `?wave=` for the new-scene wave), and `?apiwait=ms` holds the answer to a change.
- 6.3 s from showing to clearing includes the library's capture of the page and runs in a background tab; it may be shorter in a front tab. Not checked.
