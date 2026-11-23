# Challenges

## 2026-11-23 Task 2: face direction pointed the wrong way on backward legs
- Found by: the property test "on a straight line the angle is the line angle (either direction)". Counterexample: path (0,0) to (0,-1), f = 0.01, backward.
- What I got wrong: for a backward leg I looked at the point 1% behind, then negated the angle a second time. The first step already gave the travel direction, so the object faced backward.
- Fix: the look-ahead case uses the angle as measured; only the segment-based fallbacks (past an end, repeated points) flip the direction. Both the property test and the unit tests pass.

## 2026-11-23 Task 6: end of the lap was 0.9999999999 instead of exactly 1
- Found by: the property test "f is 1 at the end of the lap". Counterexample: Bounce, pauses at 0 (0.5 s) and 0.9 (1 s), speed 69.
- What I got wrong: the timeline added stretch and pause times one by one, so the running total could end a hair above the lap length. The last moment of the lap then landed inside the last stretch, not past it, and gave a fraction just under 1.
- Fix: `fractionAtLapTime` now computes the lap length with the same sum as `lapLengthMs` and returns exactly 1 at or after it. Objects now land exactly on the path end.

## 2026-11-23 Task 16: GIF size picked up the MP4 even-size rounding
- Found by: the property test "never bigger than 480 px". Counterexample: a 2 x 11 scene. The GIF plan took the MP4 plan's even-rounded size (12) and then capped it, so it came out 1 px larger than the scene.
- What I got wrong: I built the GIF size from the MP4 plan. The even-size rule is an H.264 rule; GIFs do not need it.
- Fix: the GIF size is now worked out from the scene's own size. The rest of the GIF plan (length, frame count) still uses the shared plan.

## 2026-11-23 Task 17 check: frame count was off by one on rare inputs
- Found by: the Task 13 property test "frame count = duration x fps", which failed on one run out of many (random inputs differ each run). The code divided by 1000 and then multiplied by fps; the test multiplied first. At an exact half frame the two orders round differently.
- What I got wrong: I divided first, which adds a rounding step for no reason.
- Fix: both the MP4 plan and the GIF plan now multiply first and divide last (`duration x fps / 1000`). Whole-number inputs stay exact. 25 repeat runs of the plan and GIF tests passed.

## 2026-11-23 Hooks: could not see them fire from the Kiro Crew chat
- What happened: after writing the hook files I saved matching files (for example `src/engine/index.ts`) and watched for the hook prompts. None appeared. Kiro loads hooks when a session starts, and the Kiro Crew dashboard does not fire file-save events (its docs say these triggers never fire there).
- What I did instead: checked that every file is valid v1 JSON, checked each matcher against all 92 project files (they match 1 to 20 files each), and ran each hook's job by hand.
- To confirm for real: open the project in Kiro, start a new session, save a matching file, and look for the hook's prompt.

## 2026-11-23 CLI hooks and Figma MCP: two things only a person can do here
- Hooks: the agent and its two hooks validate (`kirocrew agent validate`: 0 problems) and the scripts work when fed the same JSON a hook receives. I could not watch them fire in a Crew session: the project agent cannot be started as a subagent from this folder (allowed roots), and project agent hooks run only after the owner presses "Turn on" for the folder.
- Figma: the write to `.kiro/settings/mcp.json` was refused by a permission rule. Figma also admits only allow-listed OAuth clients, so the sign-in may be refused too.

## 2026-11-23 Crew runs agent hooks and MCP only from user-level agents
- What happened: hooks and MCP servers put in a project agent (`.kiro/agents`) are ignored by Crew. Only an agent in `~/.kiro/agents` runs them (James checked Crew's docs). The agent itself may not write to `~/.kiro/agents`: the write was refused as a protected config path, and I did not look for another way.
- Result: the project copy is the source and what the repo shows. The user-level copy is what runs during the build. Both must be kept in sync.
- What I did: added `scripts/kiro-hooks/install-user-agent.mjs`. James runs it; it builds the user-level copy from the project copy (absolute hook paths, Figma listed in the agent) and refuses any MCP server with a literal secret. `--check` says whether the two copies match. The transform has 9 tests.
