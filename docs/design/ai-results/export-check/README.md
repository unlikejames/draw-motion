# Export check: preview against MP4 and GIF (29 Nov)

**STAND-IN DESIGNER (no AI key), not Gemini.** One scene from `api/mockDesigner.ts` for "Make a bouncy reel for my new
sneakers, 20% off this week" with the sneaker photo (Reel 1080 x 1920, 6 s). The designer never changes opacity, so the
check gives the photo 60% → 100% (`src/dev/exportCheckPlan.ts`). The scene has a wipe-up hook that leaves at 2.7 s, a pop
with scale 0.9 → 1.05 and that opacity on the photo, pop and fade on the offer, and a pop on the "Shop now" button.

How: `npm run dev`, open `/export-check.html`. It exports with the real `exportMp4` (WebCodecs H.264, 30 fps, 180 frames)
and `exportGif` (gifenc, 15 fps, 270 x 480, 90 frames). It reads frames back, the MP4 through a `<video>` seek to the
middle of each frame and the GIF through `ImageDecoder`. It compares each with the preview drawn the way the stage player
draws it: one PoseCache, uneven 10-24 ms steps, caught exactly at the frame's time. The pictures are saved through a
dev-only endpoint (`vite.config.ts`, this folder only).

| Moment | Time | MP4 frame | MP4 vs preview (mean of 255, % pixels off) | GIF frame | GIF vs preview | One MP4 frame off (control) |
| --- | --- | --- | --- | --- | --- | --- |
| hook wipe-up in | 0.333 s | 10 | 0.65, 0.05% | 5 | 1.44, 0.08% | 1.44, 0.48% |
| photo pop, scale, opacity | 0.667 s | 20 | 0.74, 0.05% | 10 | 1.48, 0.04% | 1.59, 1.19% |
| hook fades out (leaves early) | 2.533 s | 76 | 0.82, 0.03% | 38 | 1.62, 0.13% | 6.82, 4.05% |
| button pop in | 4.400 s | 132 | 0.84, 0.07% | 66 | 1.73, 0.22% | 2.22, 0.99% |

Verdict: every exported frame matches the preview at the same time. What is left is the H.264 and 256-colour GIF loss: under
1 of 255 for the MP4, under 2 for the GIF (some banding in the background gradient). The control shows the check would see a
frame that is one step off: 2 to 9 times the difference.

Pictures (preview | MP4 | GIF): `1-333ms.png`, `2-667ms.png`, `3-2533ms.png`, `4-4400ms.png`.

First run: the moments were half way into each look, and at 0.4 s the eased wipe was already 83% done. The cut was above the
letters, so one frame off looked the same. The moments now sit a quarter of the way in. Nothing in the export had to be fixed.

## Changed by hand (29 Nov, manual controls)

Same scene, then changed with the edit functions the manual controls call (`handChanged` in `src/dev/exportCheckPlan.ts`): a gradient
background (#FFF1F2 → #6B3FD8, 45°), the photo fades in with Slow takes (0.8 s), size 80% → 120%, opacity 50% → 100%, pops out at 5 s;
the hook is size 120, Black, left-aligned, yellow at 80% opacity (#FACC15CC), wipes in from the left and fades out at 4.5 s.
Run: open `/export-check.html?scene=hand`.

| Moment | Time | MP4 vs preview | GIF vs preview | One MP4 frame off (control) |
| --- | --- | --- | --- | --- |
| photo fades in (Slow), size and opacity | 0.733 s | 0.62, 0% | 2.16, 0% | 1.10, 0.93% |
| hook wipes in from the left, Black, left, yellow 80% | 1.200 s | 0.71, 0.12% | 2.22, 0.01% | 1.90, 1.86% |
| gradient 45°, photo and hook mid-run | 3.000 s | 0.84, 0.22% | 2.33, 0.12% | 1.83, 1.38% |
| photo pops out | 4.867 s | 0.80, 0% | 2.21, 0.32% | 3.26, 2.90% |

Verdict: the hand-changed scene exports exactly as it previews. MP4 is under 1 of 255; the GIF is about 2 (its 256 colours band the
gradient). The control is 1.4 to 4 times the MP4 difference, so a one-frame error would show. Nothing needed fixing.
Pictures: `hand-1-733ms.png`, `hand-2-1200ms.png`, `hand-3-3000ms.png`, `hand-4-4867ms.png`.
