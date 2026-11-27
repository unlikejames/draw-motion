---
inclusion: always
---

# Tech

## Stack
- Vite + React 18 + TypeScript (strict).
- State: Zustand, with undo/redo as snapshots of the document (max 50).
- Drawing and playback: one HTML Canvas 2D for the scene, with SVG overlay only for editing handles.
- Export: WebCodecs `VideoEncoder` (H.264) + `mp4-muxer` for MP4; `gifenc` for GIF.
- Tests: Vitest for unit tests, fast-check for property-based tests on the motion maths.
- Hosting: Vercel (live at trydrawmotion.vercel.app): the static build plus one serverless function, `api/setup` (Spec 5, see ai-setup.md). Everything else runs in the browser. Moved from Netlify to Vercel on 2026-11-27 (James).

## Folder layout
```
src/
  app/          start screen, editor shell, routing
  editor/       tools (move, freehand, pen), panels, handles
  engine/       pure motion maths (no React, no DOM)
  render/       canvas drawing of a scene at time t
  export/       mp4 and gif encoders
  templates/    template definitions (data only)
  store/        zustand store, history
  ui/           shared components (buttons, sliders, toggles)
```

## Motion engine rules (src/engine)
- Pure functions only, so they are easy to test.
- A path is a list of points. Bézier paths are flattened to points before the engine sees them, so the engine never knows which tool drew the path.
- Build cumulative arc length once per path; position at fraction f = point at f x total length.
- Face direction: angle from the position at f to the position slightly ahead (about 1%). Without loop, clamp near the end (use the last segment's angle at f = 1).
- Speed and spacing are 0-100 (%). Moving time (ms) = 10000 − (speed x 98), so speed 0 = 10 s and speed 100 = 0.2 s.
- Spacing is a head start, so objects are already spread out like a train from the first frame. Each object has its own clock: object i runs ahead of object 0 by i x (spacing / 100) x moving time. Each object stops at a pause point when it reaches it. With loop, this repeats every lap. Without loop, an object that reaches the end stops there and waits.
- Loop wraps f to 0-1; loop + reverse ping-pongs.
- Feels are easing functions on a 0-1 input, and every feel stays within 0-1: glide = ease-in-out, bounce = a ball landing at the end (arrives, bounces back a little, settles at 1), zip = fast start soft stop, steady = constant speed (linear, q maps to q exactly). A feel runs on each moving stretch between stops (path start, pause points, path end), never on a pause, so objects stop exactly at each pause point. With no pauses there is one stretch.
- Pause points: a path can carry stops, each `{ at: fraction 0-1, seconds, overrides? }`. A stop holds every object by default. `overrides` is keyed by object id: `{ stops: false }` lets that object pass, `{ stops: true, seconds }` gives it its own hold. Lap time is per object (moving time plus its own pauses). Total trip time = moving time + sum of pauses. Map elapsed time to fraction so the object holds at `at` for `seconds`, then continues. Feels apply to each moving stretch only (see above). With loop, the pauses repeat on every lap. Design the timing function for this from the start, even before the UI exists.
- Smoothness is a lag filter on position and angle, run in fixed internal steps of 1/120 s from the start of the lap (alpha = 1 − smoothness^((1000/120)/16), smoothness 0-1), so the value at time t is the same at any frame rate. Preview and export both use `PoseCache` to continue from the last frame instead of replaying from the start.

## Editor rules
- Finishing any path (Freehand release, Pen close/Enter/Done, shape placed) sets it as the selected path in the store in the same action, so panels update immediately. Cover this with a test.
- Tools can declare sub-tools. The editor shows the active tool's sub-tools in a floating bar above the bottom bar; no sub-tools, no bar.
- Selection and the active tool are not part of undo snapshots; only the document is.

## Export rules (src/export)
- Never screen-record. Render each frame with the same render function used for playback, at a fixed time step (1/fps).
- H.264 needs even width and height. Round custom sizes to even numbers for export.
- Feature-detect `VideoEncoder`. If missing (Firefox), offer GIF and say MP4 needs Chrome, Edge or Safari.
- Video only, no audio track.
- Show progress (frame n of total) and allow cancel.

## Quality
- Every engine function has unit tests; core maths also gets property-based tests (e.g. position is always on the path, f=0 is the start, f=1 is the end, reverse twice = identity).
- Keep components small. No `any`.
- Run `npm run test` and `npm run build` before saying a task is done. Add these scripts in the first setup task if they are missing.
