# Requirements: Motion engine, render and export

## Introduction
This spec proves the riskiest part of Draw Motion first: the motion maths, the canvas render and the MP4/GIF export, working end to end on a temporary dev test page. There is no real editor, tools, panels, templates or start screen here. Rules come from the steering files `product.md`, `tech.md` and `design.md`.

Terms: a **path** is a list of points. A **fraction** `f` is a position along the path from 0 (start) to 1 (end). **Moving time** is the trip time without pauses. A **pause point** is `{ at: fraction 0-1, seconds }`.

## Out of scope
The real editor, drawing tools, panels, templates, start screen, scenes, undo/redo, autosave, audio.

## Requirements

### Requirement 1: Project setup
**User story:** As the builder, I want a working project with the agreed stack and folders, so that every later task starts from the same base.

Acceptance criteria
1. THE SYSTEM SHALL provide a Vite + React 18 + TypeScript project with `strict` mode on.
2. THE SYSTEM SHALL include Zustand, Vitest and fast-check as dependencies.
3. THE SYSTEM SHALL provide the npm scripts `test` and `build`.
4. THE SYSTEM SHALL use the folder layout from `tech.md` (`app, editor, engine, render, export, templates, store, ui` under `src/`).
5. WHEN `npm run test` and `npm run build` are run on a clean checkout, THE SYSTEM SHALL finish both without errors.
6. THE SYSTEM SHALL contain no use of `any` in source files.

### Requirement 2: Path and arc-length lookup
**User story:** As the builder, I want a path built from points with a fast position lookup, so that objects move at an even pace along any shape.

Acceptance criteria
1. WHEN a path is created from a list of points, THE SYSTEM SHALL compute the cumulative arc length once and reuse it for every lookup.
2. WHEN a position is requested at fraction `f`, THE SYSTEM SHALL return the point at `f` x total length along the path.
3. WHEN `f` is 0, THE SYSTEM SHALL return the first point. WHEN `f` is 1, THE SYSTEM SHALL return the last point.
4. IF `f` is outside 0-1, THE SYSTEM SHALL clamp it to 0-1.
5. IF a path has fewer than 2 points or a total length of 0, THE SYSTEM SHALL return the single point (or a safe default) without throwing.
6. THE SYSTEM SHALL keep the engine free of React and DOM code.

Property-based tests: position is always on the path (within a small tolerance); `f=0` is the start; `f=1` is the end; position distance travelled grows with `f`.

### Requirement 3: Speed, spacing and timing
**User story:** As a user, I want to set speed and the gap between objects, so that my objects move how I want.

Acceptance criteria
1. WHEN speed is set (0-100), THE SYSTEM SHALL compute moving time in ms as 10000 − (speed x 98).
2. IF speed or spacing is outside 0-100, THE SYSTEM SHALL clamp it to 0-100.
3. THE SYSTEM SHALL give each object its own clock. Object i SHALL run ahead of object 0 by i x (spacing / 100) x moving time.
4. WHEN time is 0, THE SYSTEM SHALL already place the objects spread along the path like a train (not bunched at the start).
5. WHEN spacing is 0, THE SYSTEM SHALL place all objects at the same position at every time.

Property-based tests: moving time falls as speed rises; with spacing 0 all objects share one position; the head start of object i grows with i and with spacing.

### Requirement 4: Loop and reverse
**User story:** As a user, I want to loop or ping-pong the motion, so that a short path can fill a longer video.

Acceptance criteria
1. WHEN loop is off, THE SYSTEM SHALL hold an object at the end of the path once it arrives, and keep it there.
2. WHEN loop is on, THE SYSTEM SHALL wrap the fraction back to 0-1 each lap.
3. WHEN reverse is on and loop is off, THE SYSTEM SHALL move the object from the end to the start.
4. WHEN loop and reverse are both on, THE SYSTEM SHALL ping-pong: forward, then backward, then forward again.
5. THE SYSTEM SHALL give the same result for the same time every time it is asked (no hidden state).

Property-based tests: reverse applied twice gives the original fraction; looped fraction is always within 0-1; for any time `t`, `f(t)` and `f(t + lap)` match when loop is on.

### Requirement 5: Face direction
**User story:** As a user, I want an object to turn to face where it is going, so that a car or arrow points the right way.

Acceptance criteria
1. WHEN face direction is on, THE SYSTEM SHALL return the angle from the position at `f` to the position about 1% further along the path.
2. WHEN face direction is off, THE SYSTEM SHALL return an angle of 0.
3. IF loop is off and `f` is near the end, THE SYSTEM SHALL use the angle of the last segment.
4. WHEN the object moves backward (reverse), THE SYSTEM SHALL turn the angle to match the direction of travel.

### Requirement 6: Smoothness
**User story:** As a user, I want a smoothness control, so that movement can feel softer and less sharp at corners, and looks the same in preview and in the exported video.

Acceptance criteria
1. WHEN the smoothed position and angle at time `t` are requested, THE SYSTEM SHALL compute them by running the lag filter in fixed internal steps of 1/120 s, starting from the start of the lap, and SHALL blend the last two steps for any time between steps.
2. THE SYSTEM SHALL treat t = 0 as the start of the first lap. IF loop is on without reverse, THE SYSTEM SHALL restart the filter at each jump back to the path start.
3. THE SYSTEM SHALL use alpha = 1 − smoothness^(step ms / 16) for each step, with smoothness 0-1 and the step fixed at 1000/120 ms.
4. THE SYSTEM SHALL return exactly the same smoothed value for the same `t`, whatever frame rate, frame spacing or order of calls was used to reach it.
5. WHEN smoothness is 0, THE SYSTEM SHALL return the unfiltered value.
6. IF the angle wraps around (for example from 359° to 1°), THE SYSTEM SHALL take the short way round.

Property-based tests: the smoothed value at `t` is the same whatever frame rate is used to reach it (30 fps, 60 fps, uneven steps, or a jump straight to `t`); the filtered value always lies between the old and new values; smoothness 0 returns the input.

### Requirement 7: Feels
**User story:** As a user, I want Glide, Bounce, Zip and Steady presets, so that motion has a character without any curves to edit.

Acceptance criteria
1. THE SYSTEM SHALL provide four feels, applied before the path lookup: Glide (ease-in-out), Bounce, Zip (fast start, soft stop), Steady (constant speed, no easing: maps q to q exactly). (Float was removed on 2026-11-23: too close to Glide.)
2. THE SYSTEM SHALL make Bounce behave like a ball landing at the end: it arrives, bounces back a little, and settles at 1. It SHALL stay within 0-1, so no clamping is needed.
3. WHEN the input is 0 or 1, every feel SHALL return 0 or 1 respectively.
4. THE SYSTEM SHALL keep every feel within 0-1 for every input within 0-1.
5. THE SYSTEM SHALL apply a feel to the moving parts only, never to pauses. IF a path has pause points, THE SYSTEM SHALL apply the feel separately to each stretch between stops, so the object stops exactly at each `at`.

Property-based tests: every feel stays within 0-1; every feel maps 0 to 0 and 1 to 1; Glide, Zip and Steady never decrease as the input rises.

### Requirement 8: Pause points
**User story:** As a user, I want objects to stop at chosen spots for a while, so that a product can pause for a moment.

Acceptance criteria
1. THE SYSTEM SHALL let a path carry several pause points, each with `at` (0-1) and `seconds`.
2. THE SYSTEM SHALL set the total trip time of each object to moving time plus the sum of that object's own pauses.
3. WHEN an object reaches a pause point, THE SYSTEM SHALL hold it at `at` for `seconds`, then let it continue.
4. THE SYSTEM SHALL give every object its own pauses on its own clock, so objects stop one after another at the same point.
5. WHEN loop is on, THE SYSTEM SHALL repeat the pauses on every lap.
6. WHEN loop is off, THE SYSTEM SHALL let an object that reaches the end stop there and wait.
7. IF two pause points share the same `at`, THE SYSTEM SHALL add their seconds together.
8. IF `at` is outside 0-1 or `seconds` is negative, THE SYSTEM SHALL clamp the value (0-1 for `at`, 0 or more for `seconds`).
9. WHEN reverse is on, THE SYSTEM SHALL apply pauses at their same places on the path.
10. THE SYSTEM SHALL make a pause point stop all objects on the path by default.
11. THE SYSTEM SHALL let a pause point carry per-object overrides, each naming an object and saying either "does not stop here" or "stops for its own seconds".
12. WHEN an object has no override at a pause point, THE SYSTEM SHALL behave exactly as if overrides did not exist.
13. WHEN an object is marked "does not stop here", THE SYSTEM SHALL let it pass that point without holding, and leave its trip time shorter by that pause.
14. THE SYSTEM SHALL compute the lap time of each object on its own: moving time plus that object's pauses.
15. WHEN several objects hold at the same pause point, THE SYSTEM SHALL let them overlap. It SHALL NOT move them apart.
16. IF an override names an object that is not on the path, THE SYSTEM SHALL ignore it. IF an override gives negative seconds, THE SYSTEM SHALL use 0.
17. THE SYSTEM SHALL leave different speed or feel per object to a duplicated path. Overrides cover pauses only.

Property-based tests: total trip time equals moving time plus pauses; fraction never decreases over time (forward, no loop); during a pause the position does not change; with no pauses the result equals the plain motion; an object with no overrides behaves exactly as before; an object marked "does not stop" passes every point without holding (its motion equals the motion with no pauses); each object's lap time equals moving time plus its own pauses.

### Requirement 9: Render a scene at time t
**User story:** As the builder, I want one render function that draws any moment of a scene, so that preview and export look identical.

Acceptance criteria
1. WHEN given a scene and a time `t`, THE SYSTEM SHALL draw that moment on a Canvas 2D.
2. THE SYSTEM SHALL draw objects of three kinds: image, shape and text, at the position and angle from the engine.
3. WHEN rendering for export, THE SYSTEM SHALL NOT draw the path line or any editing handles.
4. WHEN rendering for the dev page preview, THE SYSTEM SHALL be able to show the path line.
5. THE SYSTEM SHALL use this same function for playback and for export.
6. IF an image has not loaded, THE SYSTEM SHALL draw a placeholder and not throw.
7. THE SYSTEM SHALL leave all user images in the browser. No image is sent anywhere.

### Requirement 10: MP4 export
**User story:** As a user, I want to export my motion as an MP4 made in the browser, so that I can post it.

Acceptance criteria
1. WHEN export starts, THE SYSTEM SHALL render each frame with the render function at a fixed time step of 1/fps. It SHALL NOT screen-record.
2. THE SYSTEM SHALL offer 30 fps and 60 fps.
3. THE SYSTEM SHALL let the user set length as a number of loops (whole laps, including pauses). One lap is the longest lap of any object in the scene.
4. THE SYSTEM SHALL encode H.264 with `VideoEncoder` and mux with `mp4-muxer`, video only, no audio.
5. THE SYSTEM SHALL round export width and height to even numbers.
6. WHILE exporting, THE SYSTEM SHALL show progress as frame n of total.
7. WHEN the user cancels, THE SYSTEM SHALL stop encoding, free its resources and return no file.
8. WHEN export finishes, THE SYSTEM SHALL offer the MP4 as a download.
9. IF encoding fails, THE SYSTEM SHALL show a clear message and leave the page usable.
10. THE SYSTEM SHALL compute the total frame count as duration x fps, rounded, and produce exactly that many frames.
11. THE SYSTEM SHALL export at the scene format's real pixel size: Reel 9:16 = 1080 x 1920, Post 4:5 = 1080 x 1350 (was 1:1, changed 2026-11-26), Wide 16:9 = 1920 x 1080. Custom uses its own pixel size, rounded to even numbers.
12. THE SYSTEM SHALL render each frame directly at that size, so the video is sharp. It SHALL NOT enlarge the preview.
13. THE SYSTEM SHALL give identical frame times and identical object poses when the same scene is exported twice.
14. THE SYSTEM SHALL advance smoothing frame by frame from the previous frame, so export time grows in line with the number of frames.

Property-based tests: frame count equals duration x fps; exported dimensions are always even; frame times are evenly spaced by 1/fps; the preset sizes are exactly as listed.

### Requirement 11: GIF fallback
**User story:** As a user on a browser without video encoding, I want a GIF instead, so that I can still export.

Acceptance criteria
1. WHEN the page loads, THE SYSTEM SHALL feature-detect `VideoEncoder`.
2. IF `VideoEncoder` is missing, THE SYSTEM SHALL offer GIF and say that MP4 needs Chrome, Edge or Safari.
3. IF H.264 is not supported for the chosen size, THE SYSTEM SHALL fall back to GIF with a clear message.
4. THE SYSTEM SHALL create the GIF with `gifenc` from the same render function and time step, with progress and cancel.
5. THE SYSTEM SHALL cap GIF frame rate and size to keep file size reasonable, and say so.

### Requirement 12: Temporary dev test page
**User story:** As the builder, I want a simple test page, so that I can prove the engine and export work before building the real editor.

Acceptance criteria
1. THE SYSTEM SHALL show one canvas with one hard-coded path and 3 objects on it (one image, one shape, one text).
2. THE SYSTEM SHALL start with the 3 objects already spread along the path by the spacing value.
3. THE SYSTEM SHALL include one pause point on the path.
4. THE SYSTEM SHALL provide a feel picker (Glide, Bounce, Zip, Steady), and controls for speed, spacing, loop, reverse, face direction and smoothness.
5. THE SYSTEM SHALL provide play and pause.
6. THE SYSTEM SHALL provide an Export MP4 button with fps and loops options, progress and cancel (GIF if MP4 is not available).
7. THE SYSTEM SHALL mark the page clearly as temporary and keep it apart from `src/editor`, so it is easy to remove.
8. THE SYSTEM SHALL use plain words in the page ("feel", "path", "speed"), not "keyframe" or "easing".
9. WHEN a judge opens the page with no login or setup, THE SYSTEM SHALL work with no backend.
10. THE SYSTEM SHALL use a Reel 9:16 scene (1080 x 1920) on the dev page, shown scaled down on screen and exported at full size.
11. THE SYSTEM SHALL let the user switch the pause off for one object (the star) on the dev page, to show per-object pauses.

## Property-based test summary
| Requirement | Properties |
|---|---|
| 2 Path | position on path; f=0 start; f=1 end |
| 3 Spacing | spacing 0 = same position; head start grows with i |
| 4 Loop | reverse twice = identity; fraction within 0-1; lap repeats |
| 6 Smoothness | same value at t at any frame rate; result between old and new; smoothness 0 = input |
| 7 Feels | every feel within 0-1; 0 to 0, 1 to 1; Glide, Zip and Steady never decrease; Steady maps q to q |
| 8 Pauses | total time = moving + pauses; no movement during pause; no pauses = plain motion; no overrides = as before; "does not stop" = motion with no pauses; per-object lap = moving + own pauses |
| 10 Export | frame count; even dimensions; even frame spacing; preset sizes |

## Open points (assumed, change if wrong)
- "Length in loops" means whole laps including pauses. With loop off, one lap is the full trip of the last object.
- GIF is capped at about 15 fps and 480 px on the long side.
- The dev page uses a built-in sample image, not an upload.
