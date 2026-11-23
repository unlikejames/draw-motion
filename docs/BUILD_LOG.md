# Build log

- 2026-11-23: Saved steering files (product, tech, design, documentation). Changed the spacing rule in tech.md to a head start. No spec task yet.
- 2026-11-23: Wrote requirements.md for spec motion-engine-export (design and tasks not yet written).
- 2026-11-23: Updated requirements.md (deterministic smoothness, Bounce within 0-1, real export size). Wrote design.md for spec motion-engine-export (tasks not yet written).
- 2026-11-23: Updated tech.md (Bounce, feel per stretch, fixed-step smoothing). Added export cache and determinism to requirements/design. Wrote tasks.md for spec motion-engine-export.
- 2026-11-23: Task 1 (spec motion-engine-export): project setup done. Vite, React 18, strict TypeScript, Zustand, Vitest, fast-check, mp4-muxer, gifenc, ESLint no-explicit-any. Tests and build pass.
- 2026-11-23: Added safety.md steering (5 rules).
- 2026-11-23: Task 2 (path lookup and face angle, engine/types.ts, engine/path.ts) done. One property test caught a face-direction bug on backward legs (see CHALLENGES.md).
- 2026-11-23: Task 3 (feels: glide, bounce as landing ball, zip, float) done. 25 tests pass.
- 2026-11-23: Task 4 (settings clamp, pause merge, moving time, lap and cycle length) done. 38 tests pass.
- 2026-11-23: Task 5 (head start, loop, reverse, ping-pong via lapState) done. 50 tests pass.
- 2026-11-23: Task 6 (pauses and feel per stretch, timelineAt) done. 71 tests pass. One property test caught a rounding bug at the lap end (see CHALLENGES.md).
- 2026-11-23: Task 7 (rawPose: position and face direction) done. 79 tests pass.
- 2026-11-23: Task 8 (fixed-step smoothing, pure) done. 93 tests pass. Smoothness 1 capped at 0.99 inside the filter (see DECISIONS.md).
- 2026-11-23: Task 9 (PoseCache) done. 100 tests pass. Cached results equal the pure filter exactly; 60 s ping-pong at 60 fps with 3 objects runs about 21600 filter steps.
- 2026-11-23: Task 10 (engine index and purity test) done. Phase 2 finished: 111 tests pass.
- 2026-11-23: Task 11 (scene types, preset sizes, ImageStore) done. 115 tests pass.
- 2026-11-23: Task 12 (renderScene, drawObject, fake canvas for tests) done. 129 tests pass.
- 2026-11-23: Task 13 (export plan: even sizes, preset sizes, frame count, frame times) done. 141 tests pass.
