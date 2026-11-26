# Design: Motion engine, render and export

Implements `requirements.md` in this folder. Rules from `product.md`, `tech.md` and `design.md` (steering).

## 1. Overview
```
Path + objects + settings
        |  engine (pure)         time t  ->  pose {x, y, angle} per object
        v
   renderScene(ctx, scene, t)    draws one moment on a canvas
        |                    |
   preview (rAF)        export (fixed step 1/fps)  ->  MP4 (WebCodecs) or GIF
```
One render function serves preview and export. The engine never knows about React, canvas or the tool that drew a path.

## 2. Modules and files
```
src/
  engine/
    types.ts          Point, PausePoint, PauseOverride, Feel, MotionSettings, Path, Pose
    path.ts           preparePath, pointAt, angleAt (arc-length lookup)
    feels.ts          glide, bounce, zip, steady, applyFeel
    timeline.ts       clampSettings, movingTimeMs, cycleLengthMs, timelineAt (the timing function)
    pose.ts           rawPose (position + angle at time t, no smoothing)
    smooth.ts         smoothedPose (fixed-step filter, pure)
    smoothCache.ts    PoseCache: remembers filter state for fast forward playback (same results as smoothedPose)
    index.ts          public exports
    *.test.ts         unit + property tests beside each file
  render/
    scene.ts          Scene, MotionObject types
    renderScene.ts    renderScene(ctx, scene, t, options)
    drawObject.ts     image / shape / text drawing
    imageStore.ts     id -> loaded image (ImageBitmap or HTMLImageElement)
  export/
    types.ts          ExportOptions, ExportProgress, ExportResult
    plan.ts           planExport (size, fps, frame count, duration) - pure
    support.ts        detectExport (VideoEncoder, H.264 config)
    mp4.ts            exportMp4
    gif.ts            exportGif
    download.ts       saveBlob
  store/
    devStore.ts       Zustand store for the dev page controls
  ui/
    Button.tsx, Slider.tsx, Toggle.tsx, Select.tsx   small shared controls
  app/
    main.tsx          entry
    dev/DevPage.tsx   TEMPORARY test page (delete later)
    dev/devScene.ts   the hard-coded scene (path, 3 objects, 1 pause)
  editor/ templates/  empty for now (.gitkeep)
```
Config files: `vite.config.ts`, `tsconfig.json` (`strict: true`, `noImplicitAny`), `vitest` config inside Vite config, `package.json` scripts `dev`, `test`, `build`.

## 3. Main types
```ts
// engine/types.ts
export interface Point { x: number; y: number }

export interface PausePoint {
  at: number                 // fraction 0-1
  seconds: number            // default hold for every object on the path
  /** Optional, keyed by object id. An object with no entry uses `seconds`. */
  overrides?: Record<string, PauseOverride>
}

export interface PauseOverride {
  stops: boolean             // false: this object passes the point without holding
  seconds?: number           // when stops is true: this object's own hold (default: the point's seconds)
}

export type Feel = 'glide' | 'bounce' | 'zip' | 'steady'

export interface MotionSettings {
  speed: number          // 0-100
  spacing: number        // 0-100
  loop: boolean
  reverse: boolean
  faceDirection: boolean
  smoothness: number     // 0-1
}

export interface Path {
  id: string
  points: Point[]        // already flattened
  pauses: PausePoint[]
  feel: Feel
  motion: MotionSettings
}

export interface Pose { x: number; y: number; angle: number }    // angle in radians

// engine/path.ts
export interface PreparedPath { points: readonly Point[]; cumulative: Float64Array; total: number }
```
```ts
// render/scene.ts
interface ObjectBase { id: string; pathId: string }       // order in scene.objects = slot on the path
export type MotionObject =
  | (ObjectBase & { kind: 'image'; imageId: string; width: number; height: number })
  | (ObjectBase & { kind: 'shape'; shape: 'circle' | 'square' | 'star'; size: number; fill: string })
  | (ObjectBase & { kind: 'text'; text: string; fontSize: number; fontWeight: number; fill: string })

export interface Scene {
  width: number; height: number        // real pixel size (Reel 1080x1920, Post 1080x1350, Wide 1920x1080)
  background: string
  paths: Path[]
  objects: MotionObject[]
}
```
An object's index `i` is its position among the objects with the same `pathId`. `i = 0` is the object at the back of the train; higher `i` is further ahead.

## 4. The timing function
`timelineAt(path, i, t, objectId?)` maps scene time `t` (ms) to a path fraction `f` (0-1) and a travel direction. Steps run in exactly this order:

1. **Clamp settings.** speed and spacing to 0-100, smoothness to 0-1, each `at` to 0-1, each `seconds` to 0 or more. Work out this object's own pause seconds at each point: the point's `seconds`, unless the point has an override for this object (`stops: false` gives 0; `stops: true` with `seconds` gives those seconds). Overrides for ids that are not on the path are never looked up, and an id is only matched as an own key (so ids like `constructor` are safe). Sort pauses by `at` and merge pauses with the same `at` (add their seconds). Drop pauses of 0 ms.
2. **Moving time.** `M = 10000 − speed × 98` ms.
3. **Lap length, per object.** `P` = sum of this object's own pause ms. `L = M + P`. Two objects on one path can have different `L`.
4. **Object clock (head start).** `τ = t + i × (spacing / 100) × M`.
5. **Loop and reverse give the timeline time `u` (0 to L) and a direction.**

| loop | reverse | `u` | direction |
|---|---|---|---|
| off | off | `min(τ, L)` | forward |
| off | on | `L − min(τ, L)` | backward |
| on | off | `τ mod L` | forward |
| on | on (ping-pong) | `w = τ mod 2L`; `u = w < L ? w : 2L − w` | forward when `w < L`, else backward |

   Backward legs run the same timeline in reverse. So pauses stay at the same places on the path (Requirement 8.9).
6. **Pauses split the timeline into stretches.** Stops are at `0 = a0 < a1 < … < an = 1` (the pause `at` values, plus both ends). A moving stretch between `a(k)` and `a(k+1)` lasts `(a(k+1) − a(k)) × M` ms. A pause at `a(k)` lasts its seconds. Walk the timeline from `u = 0`:
   - inside a moving stretch: local progress `q = time into stretch / stretch length` (0-1)
   - inside a pause: hold at `a(k)` (`q` is 1 for the stretch just finished)
7. **Feel, per stretch.** `f = a(k) + (a(k+1) − a(k)) × feel(q)`. The feel runs on each moving stretch only, never on a pause, so the object stops exactly at each `at`. With no pauses there is one stretch, and `f = feel(q)`.
8. **Position and angle** come from `f` (section 5).
9. **Smoothing** comes last (section 6).

Notes
- Order summary: clamp, moving time, lap, head start, loop/reverse, pauses, feel, lookup, angle, smooth.
- Because `f` is always inside its stretch (every feel is within 0-1), no clamp is needed.
- One lap length for export: `L` for off/off, off/on and on/off; `2L` for ping-pong. The scene lap is the longest lap of any object (each object's own `L`).
- Objects that hold at the same point may overlap. Nothing moves them apart.
- Different speed or feel per object is not an override. The tool for that is a duplicated path. Overrides cover pauses only.
- Head start uses moving time `M`, not `L`. At `t = 0` the objects are already spread like a train. Each object passes pauses on its own clock.

## 5. Path lookup and face direction
- `preparePath(points)` builds the cumulative length once. `pointAt(path, f)` clamps `f`, finds the segment by binary search, and interpolates. Fewer than 2 points or length 0 returns the single point (or `{0,0}`), never throws.
- Face direction: `angle = atan2` from `pointAt(f)` to `pointAt(f ± 0.01)`. The sign follows the **travel direction of the leg** (forward leg: ahead is `f + 0.01`; backward leg: `f − 0.01`). It does not follow a short Bounce rebound, so the object does not flip back and forth. Near an end, the last (or first) segment's angle is used. Face direction off gives angle 0.

## 6. Smoothness (deterministic)
`smoothedPose(path, prepared, i, t, objectId?)` (the object id picks that object's pauses; `rawPose`, `runStartMs` and `PoseCache.smoothedPose` take it the same way, and the cache key is path id + slot + object id):
1. Find the **run start** `t0`: `0`, or for plain loop (loop on, reverse off) the latest moment `≤ t` where the object clock `τ` crosses a multiple of `L` (the jump back to the start). Ping-pong has no jump, so it never restarts.
2. `h = 1000/120` ms. `alpha = 1 − smoothness^(h/16)`.
3. State `s = rawPose(t0)`. For `n = 1 … N` where `N = floor((t − t0) / h)`: `s = s + alpha × (rawPose(t0 + n×h) − s)`. Angle uses the shortest way: `s.angle += alpha × wrap(target − s.angle)`, `wrap` to (−π, π].
4. For the leftover `r = (t − t0 − N×h) / h`, take one more virtual step `s'` and output `s + r × (s' − s)`.
5. `smoothness = 0` gives `alpha = 1`, so the output equals `rawPose(t)` exactly (the shortcut path returns it directly).

The result depends only on `(path, i, t)`. It never depends on the frame rate or the call order.

`PoseCache` keeps `(t0, step count, s)` per object. When `t` moves forward in the same run, it continues from the saved state. When `t` goes backward, settings change, or a new run starts, it restarts. The arithmetic is identical, so cached and pure results match bit for bit. A test checks this. Uncached cost is about `t/h` steps per object per frame, which is too slow for long ping-pong exports at 60 fps on older machines. So both preview and export always use the cache; export advances frame by frame, so each frame costs only about `(1000/fps)/h` steps.

## 7. Render
```ts
export interface RenderOptions {
  scale: number              // canvas pixels per scene pixel. 1 for export; < 1 for the preview
  showPaths: boolean         // true on the dev page preview, false in export
  images: ImageStore
  cache?: PoseCache          // optional, for fast preview
}

export function renderScene(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  scene: Scene,
  t: number,                 // ms
  options: RenderOptions,
): void
```
Steps: reset the transform and set `scale`; fill the background; if `showPaths`, stroke each path in indigo `#6366F1` and draw the pause marker in orange `#F97316`; for each object, get its pose, translate and rotate, then draw by kind. A missing image draws a grey placeholder box. No exceptions leave the function.

Preview: the dev page canvas is `1080×1920` scaled down by CSS and by `scale`. Export: an `OffscreenCanvas` at the real size with `scale = 1`, so frames are sharp and never enlarged.

## 8. Export pipeline
`planExport(scene, { fps, loops })` (pure) returns `{ width, height, fps, durationMs, frameCount }`:
- `width`, `height` = scene size rounded to even numbers (presets are already exact).
- `durationMs = loops × lap`, where `lap` is the longest lap of any object in the scene (each object's own lap, section 4). A path with no objects counts as one object with the default pauses.
- `frameCount = round(durationMs / 1000 × fps)`; frame `n` has `t = n × 1000 / fps`.

**MP4 (`exportMp4`)**
1. `detectExport()` checks `VideoEncoder` exists and `VideoEncoder.isConfigSupported` accepts H.264 for this size and fps (tries High profile level strings `avc1.640034`, `avc1.64002A`, `avc1.640028`). If not, the caller offers GIF with the message from Requirement 11.
2. Create `Muxer` from `mp4-muxer` (`ArrayBufferTarget`, video `avc`, no audio, `fastStart: 'in-memory'`).
3. Create `VideoEncoder` with `output` feeding `muxer.addVideoChunk`. Bitrate is about `width × height × fps × 0.1` bits per second.
4. Create one `PoseCache` for the export and pass it to every `renderScene` call. Loop `n = 0 … frameCount − 1` in order (time only moves forward, so the cache continues from the last frame and total smoothing cost is O(frames), not O(frames × steps)): `renderScene` on the `OffscreenCanvas`, make `new VideoFrame(canvas, { timestamp: n × 1e6 / fps })`, `encoder.encode(frame, { keyFrame: n % (2 × fps) === 0 })`, `frame.close()`.
5. Every few frames: report progress `{ frame, total }`, check the `AbortSignal`, and wait while `encoder.encodeQueueSize` is above 8. This keeps memory low and the page responsive.
6. At the end: `await encoder.flush()`, `muxer.finalize()`, return a `Blob` of type `video/mp4`.
7. Cancel: on abort, `encoder.close()`, drop the muxer, close any open frame, and return `{ status: 'cancelled' }` with no file. An encoder error returns `{ status: 'error', message }` and the page stays usable.

**GIF (`exportGif`)**
- Same `renderScene` and the same time step. Size capped to 480 px on the long side (aspect kept), fps capped to 15, and the page says so.
- Each frame: render to a small `OffscreenCanvas`, `getImageData`, `quantize` (256 colours), `applyPalette`, `writeFrame` with delay `round(1000 / fps)` ms. `finish()` gives bytes, then a `Blob` of type `image/gif`. Same progress and cancel.

**Download:** `saveBlob(blob, name)` uses an object URL and a temporary link. No upload anywhere.

## 9. Dev test page (temporary)
`src/app/dev/DevPage.tsx` shows the Reel 9:16 scene scaled to fit, with one hard-coded S-shaped path, 3 objects (sample image, circle, text) and one pause point at `at = 0.5`, 1.5 s. Controls: play/pause, feel picker, speed, spacing, loop, reverse, face direction, smoothness, fps (30/60), loops, Export button, progress bar and cancel. A banner says "Temporary test page". State lives in `devStore.ts`. Preview time comes from `requestAnimationFrame` (variable frame rate). Because smoothing is deterministic, the preview and the export match.

## 10. Test plan
| Area | Unit tests | Property tests (fast-check) |
|---|---|---|
| path | segment lookup, 0-1 and degenerate paths | position on path; f=0 start; f=1 end; distance never decreases |
| feels | known values at 0, 0.5, 1 | all within 0-1; 0 to 0 and 1 to 1; Glide, Zip and Steady monotone; Steady q to q |
| timeline | each row of the loop/reverse table; head start at t=0; pause hold; merged pauses; clamped inputs; per-object overrides (no stop, own seconds, unknown ids, `constructor` as an id) | total time = M + pauses; fraction never decreases (forward, no loop); position still during pause; no pauses = plain feel; reverse twice = identity; `f(t + lap) = f(t)` with loop; spacing 0 = same position; **no overrides = as before; "does not stop" = motion with no pauses; per-object lap = moving + own pauses** |
| pose | angle on a straight line; angle on reverse leg; near end | angle matches travel direction on random polylines |
| smooth | known filter values; wrap at 359° to 1° | **same value at t from 30 fps, 60 fps, uneven steps and a direct jump**; stays between old and new; smoothness 0 = input; `PoseCache` equals pure result |
| render | fake context records draw calls: paths hidden when `showPaths` is false; placeholder for missing image; scale applied | none |
| export plan | presets give 1080x1920, 1080x1350, 1920x1080; odd custom size rounds to even; duration uses the longest object lap | frame count = duration x fps; sizes always even; frame times evenly spaced |
| export run | fake `VideoEncoder` and muxer: exact frame count, progress calls, cancel closes everything, error path; **same scene exported twice gives identical frame times and identical poses per frame** | none |
| store / editor rules | none yet | none |

Manual check (Chrome): run the dev page, export MP4 at 30 and 60 fps, open the file and compare with the preview; check it is 1080x1920. Check Firefox shows the GIF offer.

Before a task is done: `npm run test` and `npm run build` must pass (steering rule).

## 11. Design decisions
- **Feel per stretch:** with pauses, the feel runs on each stretch so the object stops exactly at `at`. A single feel over the whole trip would stop at the wrong place.
- **Bounce as a landing ball:** stays within 0-1, so a stretch never overshoots its stop.
- **Fixed-step smoothing:** the same value at any frame rate, at the cost of replaying steps. `PoseCache` removes that cost in preview.
- **Backward legs reuse the timeline in reverse:** pauses stay at the same places.
- **Scene in real pixels:** the preview only scales down. Export never scales up.
- **Per-object pauses:** one shared path, a pause point that stops everyone by default, and optional per-object overrides (no stop, or own seconds). Objects that hold at the same point may stack. Duplicate path is the tool for a different speed or feel.

## 12. Steering
`tech.md` was updated to match this design (Bounce, feel per stretch, fixed-step smoothing, cache in export).
