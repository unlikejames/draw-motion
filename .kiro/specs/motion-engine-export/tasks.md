# Tasks: Motion engine, render and export

Implements `requirements.md` and `design.md` in this folder. Tasks run in order. Each task ships with its own tests.

Marks: **[PBT]** = the task includes property-based tests (fast-check). `R3.4` = Requirement 3, criterion 4.

After every task (steering rule `documentation.md`): run `npm run test` and `npm run build`, then update `docs/BUILD_LOG.md`, and `docs/KIRO_USAGE.md`, `docs/DECISIONS.md`, `docs/CHALLENGES.md` when they apply.

## Phase 1: Setup
- [x] 1. Project setup. Vite + React 18 + TypeScript (`strict`), Zustand, Vitest, fast-check, `mp4-muxer`, `gifenc`. Scripts `dev`, `test`, `build`. Create the `src/` folders from `tech.md` (empty ones get `.gitkeep`). Add a `.gitignore` and a check that fails on explicit `any`. One smoke test.
  - Done when: `npm run test` and `npm run build` pass on a clean install. (Check for explicit `any`: `npm run lint`.)
  - Covers: R1.1-R1.6.

## Phase 2: Engine (pure, no React or DOM)
- [x] 2. Engine types and path lookup. `engine/types.ts`, `engine/path.ts`: `preparePath`, `pointAt`, `angleAt`. Cumulative length built once, binary search, clamped `f`, safe on short or zero-length paths. **[PBT]** position on the path; f=0 start; f=1 end; distance never decreases.
  - Covers: R2.1-R2.6.
- [x] 3. Feels. `engine/feels.ts`: glide, bounce (landing ball), zip, steady (added later), `applyFeel` (float was removed later). **[PBT]** every feel within 0-1; 0 to 0 and 1 to 1; glide and zip never decrease.
  - Covers: R7.1-R7.4.
- [x] 4. Settings and timing basics. `engine/timeline.ts` part 1: `clampSettings`, sort and merge pauses, `movingTimeMs`, `cycleLengthMs` (L and 2L). **[PBT]** moving time falls as speed rises; clamped values stay in range; merged pauses keep the same total seconds.
  - Covers: R3.1, R3.2, R8.1, R8.2, R8.7, R8.8.
- [x] 5. Timeline: head start, loop, reverse. `timelineAt` without pauses: object clock with head start, the loop/reverse table (off/off, off/on, on/off, ping-pong), direction. **[PBT]** spacing 0 gives one shared position; head start grows with `i` and spacing; reverse twice = identity; looped `f` within 0-1; `f(t + lap) = f(t)` with loop; same `t` gives same result.
  - Covers: R3.3-R3.5, R4.1-R4.5.
- [x] 6. Timeline: pauses and feel per stretch. Extend `timelineAt`: split into stretches, hold at each `at`, feel per stretch, pauses on backward legs at the same places, repeat each lap, wait at the end without loop. **[PBT]** total time = moving + pauses; fraction never decreases (forward, no loop); position still during a pause; no pauses = plain feel; object stops exactly at each `at`.
  - Covers: R7.5, R8.1-R8.9.
- [x] 7. Pose: position and face direction. `engine/pose.ts` `rawPose(path, i, t)` returns `{x, y, angle}`. Angle follows the leg's travel direction; end segment used near the ends; 0 when face direction is off. **[PBT]** on random polylines the angle matches the travel direction; position equals the lookup of the timeline fraction.
  - Covers: R5.1-R5.4.
- [x] 8. Smoothing (pure). `engine/smooth.ts` `smoothedPose`: fixed 1/120 s steps from the run start (t=0, or each jump back in a plain loop), blend for the remainder, shortest-way angle, smoothness 0 returns the raw value. **[PBT]** same value at `t` from 30 fps, 60 fps, uneven steps and a direct jump; result between old and new; smoothness 0 = input.
  - Covers: R6.1-R6.6.
- [x] 9. PoseCache. `engine/smoothCache.ts`: keeps filter state per object, continues when `t` moves forward in the same run, restarts on backward `t`, setting change or new run. **[PBT]** cached result equals the pure `smoothedPose` exactly for random forward, backward and jumping call orders. Add a speed test: a long ping-pong run at 60 fps stays linear in frames.
  - Covers: R6.4, R10.14.
- [x] 10. Engine index. `engine/index.ts` public exports, and a test that no file under `src/engine` imports React or DOM types.
  - Covers: R2.6.

## Phase 3: Render
- [x] 11. Scene types and image store. `render/scene.ts` (`Scene`, `MotionObject`), `render/imageStore.ts` (id to loaded image, safe when missing).
  - Covers: R9.2, R9.6.
- [x] 12. Render function. `render/renderScene.ts` and `render/drawObject.ts`: `renderScene(ctx, scene, t, options)` with `scale`, `showPaths`, optional `PoseCache`. Draws image, shape (circle, square, star) and text at the engine pose and angle. Paths and pause markers only when `showPaths` is true. Placeholder for a missing image. Tests with a fake context that records calls: paths hidden when off, scale applied, placeholder drawn, nothing thrown.
  - Covers: R9.1-R9.7.

## Phase 4: Export
- [x] 13. Export plan. `export/types.ts`, `export/plan.ts`: `planExport(scene, { fps, loops })` returns even width and height, fps, duration, frame count, and frame times. Preset sizes Reel 1080x1920, Post 1080x1350 (4:5 since 2026-11-26), Wide 1920x1080. **[PBT]** frame count = duration x fps; sizes always even; frame times evenly spaced by 1/fps; preset sizes exact.
  - Covers: R10.1-R10.3, R10.5, R10.10-R10.12.
- [x] 14. Export support detection. `export/support.ts`: feature-detect `VideoEncoder`, try the H.264 codec strings with `isConfigSupported`, return `mp4` or `gif-only` with the message "MP4 needs Chrome, Edge or Safari". Tests with fake globals.
  - Covers: R11.1-R11.3.
- [x] 15. MP4 export. `export/mp4.ts`: render with `OffscreenCanvas` at real size, one `PoseCache` for the whole export advancing frame by frame, `VideoFrame` with exact timestamps, `VideoEncoder` and `mp4-muxer` (video only), progress `{frame, total}`, queue limit, cancel with `AbortSignal` that closes everything and returns no file, clear error result. Tests with a fake encoder and muxer: exact frame count, progress, cancel, error path, **same scene exported twice gives identical frame times and identical poses per frame**.
  - Covers: R10.1, R10.4, R10.6-R10.9, R10.13, R10.14.
- [x] 16. GIF export. `export/gif.ts`: same render function and time step, size capped to 480 px long side, 15 fps cap, `gifenc` quantize and write, progress and cancel. Tests: cap applied, frame count, cancel, message text about the cap.
  - Covers: R11.4, R11.5.
- [x] 17. Download helper. `export/download.ts` `saveBlob(blob, name)` with object URL cleanup. Small test.
  - Covers: R10.8.

## Phase 5: Temporary dev page
- [x] 18. Dev scene and store. `app/dev/devScene.ts` (Reel 9:16 scene 1080x1920, one S-shaped path, 3 objects: image, shape, text, one pause point at 0.5 for 1.5 s, built-in sample image). `store/devStore.ts` (Zustand) for feel, speed, spacing, loop, reverse, face direction, smoothness, playing, fps, loops. Tests for store defaults and for the scene (3 objects, 1 pause).
  - Covers: R12.1-R12.3, R12.10.
- [x] 19. Shared controls. `ui/Button`, `Slider`, `Toggle`, `Select` with visible focus rings and 44 px targets, plain wording.
  - Covers: R12.8.
- [x] 20. Dev page preview. `app/main.tsx`, `app/dev/DevPage.tsx`: scaled canvas, `requestAnimationFrame` playback with `PoseCache`, play/pause, feel picker and the six motion controls, "Temporary test page" banner, no backend. Kept apart from `src/editor`.
  - Covers: R12.4, R12.5, R12.7, R12.9.
- [x] 21. Dev page export. Export MP4 button with fps (30/60) and loops, progress bar, cancel, GIF offer when MP4 is not available, download on finish, clear error message.
  - Covers: R12.6, R10.6-R10.9, R11.2.

## Phase 6: Check and wrap-up
- [x] 22. Manual check in Chrome (and Firefox for the GIF offer). Export MP4 at 30 and 60 fps, with loop off, loop on, and ping-pong. Check: file is 1080x1920; preview and video match; objects spread like a train at frame 1; each object stops at the pause; Bounce lands at the end; cancel works; no network calls for images. Also check that switching the star's pause off (task 24) lets the star pass the stop while the others hold. Record results in `docs/BUILD_LOG.md` and anything slow or tricky in `docs/CHALLENGES.md`.
  - Covers: R10, R11, R12 (all).
  - Results (2026-11-23, Brave on James's Mac, which is Chromium; not Chrome itself):
    1. MP4 at 30 fps: smooth, matches the preview.
    2. Star switch off: the star passes the pause while the picture and SALE hold.
    3. Loop off: objects run to the end and stay there.
    4. Reverse (ping-pong): objects go to the end, come back, and hold at the pause on the way back too.
    5. Bounce: plays, objects stay on the path.
    6. MP4 at 60 fps: 455 frames for one loop (30 fps gave 227). Both match the plan formula (7.58 s lap x fps). Saved `draw-motion-1080x1920-60fps.mp4`.
    7. Cancel: a 3-loop export (1364 frames) cancelled at about frame 120. The page said "Export cancelled. No file was made."
    8. GIF fallback: no Firefox on hand, so `window.VideoEncoder` was hidden in the page. The page showed "MP4 needs Chrome, Edge or Safari. You can export a GIF instead". Export GIF saved `draw-motion-270x480-15fps.gif`.
  - Not done: a real Firefox run. It moves to final testing on the real export window.
  - Known, left as is (dev page is temporary): the time counter keeps counting after a loop-off run ends; after a GIF export the button goes back to "Export MP4".
- [x] 23. Final pass. `npm run test` and `npm run build` clean; confirm `docs/` files are up to date and counts in `KIRO_USAGE.md` are right; mark this spec done.
  - Covers: R1.5.

## Added after the first manual check
- [x] 24. Per-object pauses. A pause point stops all objects by default and may carry per-object overrides (`stops: false`, or its own `seconds`). Engine: `PauseOverride` type; `normalizePauses`, `lapLengthMs`, `cycleLengthMs`, `lapState`, `fractionAtLapTime`, `timelineAt`, `rawPose`, `runStartMs`, `smoothedPose` and `PoseCache` take the object id; export plan uses the longest object lap; `renderScene` passes each object's id. Dev page: a "Star stops at the pause" switch (off = the star passes the stop). Tests for each. **[PBT]** no overrides = exactly as before; "does not stop" = motion with no pauses; per-object lap = moving time + own pauses; hold windows use the object's own seconds.
  - Covers: R8.10-R8.17, R10.3, R12.11.

## Property-test tasks at a glance
Tasks 2, 3, 4, 5, 6, 7, 8, 9, 13, 24. Task 15 adds the export determinism test (a normal test, not property-based).
