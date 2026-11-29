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

## 2026-11-23 Spec 2: the first editor build did not match Figma
- What happened: I built the panels from the written steering and a few screenshots, drew some icons myself and guessed spacing. James compared the browser with Figma frames 02 and 08 and found many differences (tool icons, row height, top bar buttons, canvas size, card sizes).
- What I got wrong: I treated Figma as a guide instead of the source of numbers. I did not read each node with get_design_context, and I could not take my own screenshots yet.
- Fix: re-read every node, exported 50 icons and pictures from Figma, rebuilt the CSS from the numbers, added a test (`figmaValues.test.ts`) that keeps those numbers, added the "Figma is the source of truth" rule to steering, and built a harness page that shows the editor at an exact window size so the comparison can be done and repeated. It then took four more small rounds (10px edges, fonts, row states, top bar divider) that the screenshots and measured boxes made quick.

## 2026-11-23 Spec 2: the top bar divider was not centred
- What happened: the gap before the divider was bigger than the gap after it. The divider's picture is 24px wide, so the grid cell grew to 24px and the line sat in the middle of it.
- How it was found: James saw it. The harness page `?measure=1` printed the boxes (Undo and Redo end 99, divider 121, group 144 against Figma 143), which showed the 1px error too.
- Fix: the divider takes no width, its picture is placed absolutely in the middle.

## 2026-11-23 Spec 2: shell commands blocked three times
- What happened: a large file-writing command was blocked as "too large to scan", another was blocked by a rule meant for ssh that fired on an unrelated big command, and a long heredoc could not be parsed. Nothing in them ran.
- Fix: write files one at a time with the file tools and keep shell commands short. Each block cost one retry, never lost work.

## 2026-11-24 The build hooks never fired in Crew
- What happened: `kiro-hook-runs.log` stayed at 4 lines (all my hand tests) while about 60 edits touched src/render and src/engine. The "export-guard" idea (tests run after every save) was therefore never in force. The test suite was still run by hand with `npm run check` at the end of every task, so nothing broke unseen.
- What I checked: the project agent validates; the user-level copy is in sync; the scripts run correctly with hook-style JSON; `matcher "*"` is valid. A harmless save through the file tool, a save by a spawned draw-motion-dev subagent and a temporary "log every call" line in the script all produced nothing, so the script is never called.
- Likely cause: Crew's chats run as the built-in `kirocrew` worker (`kirocrew agent list`), and a Crew agent can only start from that template, so the draw-motion-dev spec is not the agent of these chats. Crew's hooks.json (Hooks page) is empty.
- Not fixed: the project has nothing more to change. What James can do is in the BUILD_LOG line for 2026-11-24.

## 2026-11-23 Spec 2: slow property tests on a busy machine
- What happened: two property tests that render a whole panel on every run (tools, pause card) timed out at the default 5 seconds once the suite had grown past 500 tests, while passing alone.
- Fix: a 30 second test timeout in `vite.config.ts`. The tests were not changed. Worth watching: they are slow because each run mounts the panel again.

## 2026-11-24 Hooks via Crew's own Hooks page: a file edit does not stick
- What I tried: Crew keeps its Hooks-page hooks in `~/.kiro/crew/hooks.json` (event, matcher, command). I wrote the two hooks there (PostToolUse with matcher write, replace or append, running `scripts/kiro-hooks/on-write.mjs`; Stop running `on-stop.mjs`), using the same scripts as before.
- What happened: the file tool said "Created", but a moment later the file was `{"hooks": []}` again with a new timestamp. The running Crew app holds its hook list in memory and saves it back, so a hand edit is overwritten. I did not use the dashboard token to call its API: that would be using the app's own credential on your behalf, which you have not approved.
- Result: no hook fires; `kiro-hook-runs.log` is unchanged (4 lines). I did not add a line by hand.
- What James can do: add the two hooks on the Crew Hooks page (steps in the BUILD_LOG line for 2026-11-24). If the page is missing or the hook shows "blocked", Crew's `capabilities.script_hooks` policy may be switched off for this install.

## 2026-11-24 Crew now fires the hooks, but they failed: `node: command not found`
- What happened: after James added the two hooks on Crew's Hooks page, both fired (run counts 2 and 1) and both ended in `error: /bin/sh: node: command not found`. Crew starts hook commands through `/bin/sh` with a short PATH that does not include `/usr/local/bin`. So `kiro-hook-runs.log` stayed empty of real lines.
- What I got wrong: I tested the scripts in my own shell, where `node` and `npx` are on the PATH, and called that proof. It only proved the scripts, not the setup around them.
- Fix in the project: `scripts/kiro-hooks/on-write.mjs` runs vitest with `process.execPath` and `node_modules/vitest/vitest.mjs`, so it needs no `npx`. Checked with `env -i PATH=/usr/bin:/bin`.
- Fix on the Hooks page (James): change `node` to `/usr/local/bin/node` in both commands. I cannot do it: Crew rewrites its hook file from memory.
- Lesson: test a hook under the environment it will run in, not under mine.

## 2026-11-24 The hook ran with status ok and did nothing: Crew sends no file path
- What happened: after the `node` fix the post-write hook ran on every tool call with status `ok` (30 runs) but `kiro-hook-runs.log` got no lines. "Ok" only meant the script exited 0 early.
- How it was found: a temporary line in the script wrote what Crew sends to a git-ignored file. Crew's note has `hook_event_name`, `cwd`, `tool_name`, `tool_response` and `session_key`. No `tool_input`, so no path. The tool name is a title (`Write File`, `Replace in File`), and the path is only inside the answer text.
- What I got wrong: I built the script for the Kiro CLI payload (`tool_input.path`, tool names like `fs_write`) and tested it only with that shape.
- Fix: `lib.mjs` reads the file from the answer text (paths with spaces work), accepts the titles, and refuses long shell-command names. Three new tests use the real payload. Then a save through Crew's file tool added real lines (12:39:58 and 12:42:49 UTC) to the log.
- Honest count of log lines: lines at 12:01:00 and 12:42:32 on 24 Nov are my hand runs of the script; the 4 older lines are hand runs too. Lines whose tool is `Write File` and that appear at the moment of a save are Crew's.
- Not yet seen: the Stop hook's first run with the fixed command (it runs when a turn ends, so it can only be read in the next turn).

## 2026-11-24 The new UI hooks found two real problems on their first run
- What happened: running `on-write-ui-words.mjs` over every current file in `src/ui` and `src/editor` flagged two things the tests never caught: the tooltip "Drag to change the layer order" in `MotionStack.tsx` (the word "layer" is on the banned list), and the colour `#b91c1c` in `ui.css` (the old danger red, not in the palette; Figma's danger colours are #FCA5A5 and #7F1D1D).
- Why the tests had missed it: 580+ tests and `npm run check` were green the whole time. No test read the words on screen or the colours in the stylesheet, so "layer" and the old red had been in the code since the Motion Stack and the danger button were built. Only the new hook looked at that.
- Fix, commit `6211b49` (2026-11-24): the tooltip now says "Drag to change the order" (James's wording), and the danger button background is `#7F1D1D` as in Figma. Then I ran `on-write-ui-words.mjs` over all 38 non-test files in `src/ui` and `src/editor`: 0 failures.
- What we learned: a rule that is only written in steering is not checked. The rule became a check only when it became a script.
- Lines in `kiro-hook-runs.log` at 13:06:40 UTC (a11y PASS, ui-words FAIL) are my hand runs under a short PATH. The two new hooks have not been added on the Hooks page yet, so no real Crew run of them exists.
- The Stop hook: its first run after the fix is real: `stop nothing to add to BUILD_LOG` at 12:47:58 UTC, page status ok.


## 2026-11-24 Spec 3 Task 3: curve fitting took several rounds
- What went wrong: the first fit of a shaky 121-point arc gave 97 points, not about 5. The split tangent was taken from the two next points, so every wobble turned it. Fix: take the tangent from points a few tolerances away (`centreTangent`). It still splits into many pieces when the wobble is close to the tolerance (3 units of wobble at tolerance 4); with wobble 2 or tolerance 8 it gives 2 to 4 points. Convert runs on the smoothed freehand line, so real lines are calmer than the test.
- The property test for "split then merge gives the same shape" failed four times on odd segments: handles pointing backwards (loops), 1-unit handles, and very long handles. These are not the shapes Remove point meets after Add point, so the test now only uses real segments (no loops, handles 5 units or more and not longer than the segment) and allows an error of 20% of the segment length. Then fixed properly: `mergeSegments` first checks whether the middle point is exactly where a split would put it (its handles give the split ratio t) and, if so, gives the original handles back exactly. So Add point then Remove point is exact; the fitted fallback (close, not exact) is only used for points that were moved or drawn by hand.
- Task 4 follow-up: the add-then-remove property test found one more case: a segment with a handle on only one end came back with a handle on both. `undoSplit` now treats a missing handle as zero length, so this case is exact too.

## 2026-11-24 The UI words hook caught two more things during task 12
- What happened: I added `scripts/kiro-hooks/scan-ui.mjs` (runs the same check as the on-write-ui-words hook over all 57 UI files). It flagged the test id `draw-layer` (the word "layer") in the drawing code, and three Figma colours of the new night-sky pieces (#F3EFE6, #2A2827, #E6DFD1) that were not in `palette.json`. The 805 tests had passed.
- Fix: the test id is now `draw-surface`; the three colours were added to the palette with their Figma node ids. The scan now reports 0 problems.

## 2026-11-24 Two bugs only the browser check found (Spec 3 task 14)
- A new pause point was unselected straight away, so its card never showed. All tests passed, because tests fire pointer events but not the click that follows. In a real browser the click ended on the marker that had just appeared under the pointer, so it went to the workspace, whose old click handler cleared the selection. Fix: removed that handler; a test now fires the click too.
- At 1430 x 757 the hint bar and the sub-tool tooltip overlapped. Fit only kept 48 px above the wooden bar and did not know about the sub-tool bar. Fix: Fit keeps room for the hint, the sub-tool bar and its tooltip.

## 2026-11-25 Spec 4 Task 1: a property test that was wrong, and a commit made too early
- The "pauses hold at the same places" property test failed on a back-and-forth path: at the turn the object is at the same place 100 ms before and after, so the test took the turn for a pause. Fixed the test (it now checks the middle moment too). The engine was right.
- My shell line committed even though `npm run check` had failed, because the pipe into `grep` hid the exit code. Commit 418d824 has the wrong test; the next commit fixes it. I now check the exit code of `npm run check` before committing.
- 2026-11-25: the Spec 3 property test "split then merge gives back exactly the same handles" failed once on a zero-length handle (a zero handle counts as no handle). The test now leaves zero handles out. The code was right.

## 2026-11-25 A colour slipped past the palette check (Spec 4 task 4o)
- The group card's Delete hover used `#f87171`, which is not in `scripts/kiro-hooks/palette.json`. The Crew hook only scans on write, and it did not report it then. Running `node scripts/kiro-hooks/scan-ui.mjs` by hand during task 8 found it (and the same colour on the new Remove button). Fixed with `filter: brightness(0.92)`, no new colour. I now run the scan before each UI commit.

## 2026-11-25 Commands blocked by the Crew batch guard
- A shell command in the same step as a file write was blocked (twice today, during 4p). The result said "user denied", but nothing ran. Fixed by running the command in the next step, after the write returned.

## 2026-11-25 Figma frames too big to read whole
- `get_design_context` on the full 1440 x 1024 frames (287:2913, 287:4720) returned about 137,000 characters, so only an outline came back. Fixed by reading the bar (287:4718) and the popover (287:6527) on their own.

## 2026-11-25 Task 4o: the selection rectangle broke two tests
- A press on empty space first waited for release to unselect. A test that only pressed (no release) failed. Fixed: the press unselects at once, a drag then draws the rectangle. The old "Delete does nothing" test was updated, since Delete now removes the selection.

## 2026-11-25 Task 4p: a removed name was still used
- Removing `COMING_SOON` from `TopBar.tsx` broke three other files. `tsc` caught it before any commit. Fixed by keeping the export.

## 2026-11-26 Task 16: a class name already in use
- The Export window's root class `.dm-export` was already the top bar's Export button. The tests passed (jsdom has no layout), but in the browser the window took the button's padding and colours and its content was squeezed into the middle. Found by the browser check; fixed by renaming the window's classes to `.dm-exportwin`, and a test now checks the class.
- Clicking in the browser while the MP4 was rendering timed out (the page is busy); waiting and taking a screenshot afterwards worked.

## 2026-11-26 Start screen v8: the same class clash again
- The new template tiles used `.dm-tile`, which was already the Objects tray tile in the Path panel. The 188 x 188 square style leaked into the tray, so its tiles filled the panel in one column. The tests passed (jsdom has no layout) and the start screen looked right, so I did not open the editor before committing. James found it. Fixed by giving the template tiles their own class, `.dm-ttile`; `trayTileSize.test.tsx` now checks that only the tray sizes `.dm-tile` (66 x 66). Lesson: grep a new class name in `editor.css` before using it; this is the second time (`.dm-export` was the first).
- The browser tool's snapshot came back empty while the start screen was still loading, and clicks inside the iframe were unreliable. Instead of clicking the size cards, a dev-only `?format=post` link opens the start screen with that size picked.

## 2026-11-26 A commit with a failing test
- The "‹ Path n" hover commit (`851959a`) went in while one test failed. My command ran the check, then the log and commit with `;` before them, so the commit did not wait for the check to pass. The failing test was right: it allows no new CSS transitions, and I had added one for the arrow. Fixed in `5327498` (a 2 px step, no transition). Lesson: chain the commit with `&&` after the check, never after `;`.
- The Kiro Crew batch guard stopped the first try of that command because a file write in the same step had not finished; running it again in the next step worked.

## 2026-11-26 The check timed out on a busy machine
- After the time readout, two runs of `npm run check` failed with no code change: first 5 test workers did not start in time, then 2 tests that render the whole editor ran past 30 s. The machine's load average was 97. The same two test files passed when run on their own, and the last full check before the docs commit had passed with the same code. Only docs and the spec changed after it, so the docs commit went in. If it happens again on James's machine, it is the load, not the code.

## 2026-11-27 Spec 5: three small snags
- The first property tests for `parseRecipe` failed on a valid recipe. The test body was an arrow that returned `expect(...)`, and fast-check read that return value as "false". Fixed by giving the bodies braces so they return nothing.
- The Figma asset host still timed out from the shell (curl exit 28), for icons and screenshots. Icons came through the plugin API (`exportAsync` as SVG). The peeking ghost's outline layer would not export, so the ghost is drawn without it. Screenshots came inline instead.
- In the browser the whole set-up took under two seconds. Each browser step takes about a second, so waiting first missed the setting-up state twice. A click on a stale ref after a reload also did nothing. Clicking by position and taking the screenshot straight after sending caught it.

## 2026-11-28 AWS would not run Bedrock for us
- The plan was Amazon Nova 2 Lite on Bedrock, our first choice for the AWS sponsor story. On James's account every Bedrock call failed with "ValidationException: Operation not allowed", for Nova 2 Lite and Nova Lite, in-region and cross-region. So it was the account, not the model or the region.
- James opened AWS support case 179580318700155. It stayed unassigned for over 24 hours, with the deadline on 3 Dec.
- What we did: the live provider became Google's Gemini 3.5 Flash Lite (one REST call in `api/setup.ts`, key in a Vercel secret). Nova stays wired as the second option behind `SETUP_PROVIDER=nova`. Because every AI call already went through one file, the switch touched only `api/setup.ts`, its tests, the privacy line, the steering file and the hook.
- Also: the browser tool's screenshots stopped working ("secret_check_failed", then a capture timeout), so the new privacy line was checked by tests only, not by eye.

## 2026-11-29 Smoothed corners without breaking shadows, tooltips and the glow
- `clip-path` gives Figma's exact squircle, but it also cuts off everything outside the box: box-shadows, the logo and undo tooltips, the Export popover. First try clipped the top bar itself and hid its popover; fixed by drawing the bar's fill as its own smoothed layer under the content. Shadows are now an SVG filter just under the box that keeps only what falls outside (feComposite "out").
- A filter on a wrapper (the usual drop-shadow trick) would have broken the prompt box's backdrop blur, so it was not used.
- Moving the prompt box into `<Squircle>` made the words and chips vanish while the AI worked: voice-glow's own sheet makes its host `position: relative`, so the absolutely placed host had no height. Found only in the live check; fixed with width and height 100% and a test.
- `squircle.ts` and `Squircle.tsx` are the same file name on macOS, so the import resolved to the wrong one ("Element type is invalid"). Renamed the helper to `squirclePath.ts`.
- `.dm-pill` set `--bd: 0px` and came later in the stylesheet, so it quietly reset the 1 px edge of the chips and Create new scene; measured with getComputedStyle and fixed with `var(--bd, 0px)`. The same kind of order bug made the Custom size window #292524 instead of #26221F; fixed with `:where(.dm-window)`.

## 2026-11-29 Keeping every AI plan inside the frame
- The first repair was not idempotent: rounding after clamping moved a box a little on each pass. Fixed with a fixed-point loop.
- The containment property test then found photos too big for a wide frame and objects scaled up 3x past the edge. Fixed with size and scale caps.
- A last failure looked like rounding (-0.00301 vs -0.003). Loosening the tolerance to 0.005 just moved the failure to -0.00501: fast-check shrinks to the edge, so it was a real overflow. Cause: a 22% text wrapped into lines taller than the frame. Fixed by shrinking the text until it fits; the tolerance went back to 0.003.
- The host blocked long inline heredoc scripts as a false positive; edits were done with file tools instead.

## 2026-11-29 Checking the stage live
- The dev server's 5-a-day limit stopped the measuring runs; measure.html now clears the visitor id each load.
- Several navigations ran before the file write they needed had finished (calls in the same step), so they measured the old page. Fixed by writing first, then navigating in the next step.
- The agent's browser could not give usable screenshots of the stage: full-page and held-wave captures timed out, and others showed stale frames from an earlier layout. The check was done with getComputedStyle numbers instead, and the wave with an `until=` poll that times when it shows and clears.
- `wait_for` with text never matched an accessible name, so it always waited its full time.

## 2026-11-29: A flaky property test found a real limit bug (On screen bar)
- The `[PBT] a dragged range` test failed once in a full check: with a scene 3.75 s long, dragging the start handle left a range of 0.25 s, under the 0.3 s minimum. The limit was rounded to the 0.1 s grid, and the end was not on the grid.
- Fix: the limits now go down (start) or up (end) to the grid, never past the minimum (`floor1`, `ceil1` in `lookEdits.ts`), with a test for 3.75 s.
