# Kiro surprises

A dated log of moments where Kiro did something unexpected (good or bad), and what changed because of it. One short entry each. Add to it every day (the /end-of-day steering asks for it). Never delete earlier entries.

Format: date, a short title, **good** / **bad** / **mixed**, what happened, what we changed.

## 2026-11-23 Face direction pointed backward on backward legs (bad, caught by a test)
- Kiro negated the angle twice for a backward leg, so objects faced the wrong way.
- A property test found it with a one-pixel counterexample. Fixed the look-ahead case; the test stays. (Task 2, see CHALLENGES.)

## 2026-11-23 The lap ended at 0.9999999999, not 1 (bad, caught by a test)
- Kiro added stretch and pause times one by one, so the total drifted a hair. Objects stopped just short of the path end.
- A property test found it (Bounce, two pauses, speed 69). Fixed by using the same sum as the lap length and returning exactly 1. (Task 6.)

## 2026-11-23 GIF size inherited the MP4 even-size rule (bad, caught by a test)
- Kiro built the GIF size from the MP4 plan, so a tiny scene came out 1 px too big. The even-size rule is for H.264 only.
- A property test found it. The GIF size now comes from the scene's own size. (Task 16.)

## 2026-11-23 Frame count off by one on rare inputs (bad, caught by a test)
- Kiro divided before multiplying, which rounds differently at an exact half frame. It showed up on one run in many.
- Changed both plans to multiply first and divide last. Lesson: random tests find what fixed examples miss. (Task 17.)

## 2026-11-23 Spacing: Kiro's first reading was "delay" (mixed)
- Kiro could read "spacing" two ways: objects leave one by one from the start (delay), or already spread out like a train (head start). Both readings are written up in DECISIONS. [check: who raised the question first?]
- We chose head start. It keeps the train look from frame one and lets each object have its own clock for pause points. Written into tech.md and DECISIONS.

## 2026-11-23 Crew ignored the project's hooks and MCP (bad)
- Hooks and the Figma server put in a project agent never ran. Crew only runs them from a user-level agent in `~/.kiro/agents`.
- Kiro could not write there (protected path) and did not look for a way around it. Instead it wrote `scripts/kiro-hooks/install-user-agent.mjs`; James runs it to build the user-level copy from the project copy. `--check` shows if they differ.

## 2026-11-23 "Too large to scan" shell block (bad, small)
- A shell command that wrote several big files at once was blocked by a Crew safety rule because it was over the size the scanner reads. Nothing in it ran.
- Kiro wrote the files one by one with the file tool and ran `npm run check` as its own command. An earlier block (a rule that fired by mistake on an unrelated command) was handled the same way. Lesson: small, separate steps.

## 2026-11-23 Kiro stayed inside the rules when a write was refused (good)
- The write to `.kiro/settings/mcp.json` was refused. Kiro logged the open step and handed James the exact file content instead of finding another way in.
- James created the file and signed in; the Figma read worked afterwards.

## 2026-11-23 Kiro built the UI from guesses and called it done (bad)
- After the first pass the tests were green and the editor looked wrong next to Figma. Green tests do not check looks.
- Changed: a permanent "Figma is the source of truth" rule in design.md, a test that holds the Figma numbers, and a screenshot check at two window sizes after every UI task.

## 2026-11-23 Kiro asked for help instead of working around a limit (good)
- The browser tool refused localhost. Kiro did not look for another way to open the page; it asked James to allow `localhost:5173` in Settings, and the check went ahead.

## 2026-11-23 Kiro deleted files without asking (bad, small)
- While reorganising downloaded Figma icons it removed three of its own just-downloaded duplicates with `rm`, which the safety rules say needs asking first. Nothing was lost (they were re-downloadable copies) and Kiro said so. It has asked or left files in place since (the unused `FeelBadge.tsx` and `fitScale.ts` are waiting for James's yes).

## 2026-11-23 The test that kept being stricter than the change (mixed)
- Several times James changed the design (hide a whole layer, no badge, 10px edges). Each time the property tests broke in the right places and pointed to every spot that still assumed the old rule. Cheap to fix because the old rule was written down as a test.

## 2026-11-24 Kiro's interface felt more technical than I expected (mixed)
<!-- James's own words. Do not edit or reword. -->
Compared with other AI coding tools I've tried, Kiro shows a lot of what's happening under the hood: shell commands, file diffs, test runs, approval prompts. As a designer who's newer to code, that felt intimidating at first. I'd love an option to hide the technical detail and just have Kiro explain things in plain words.
But it pushed me to learn. Within a day I understood what a spec, a hook and an MCP server are, why tests matter, and how my Figma file can feed the build directly. Seeing the steps made me trust the work more, because I could follow why each change happened. Kiro didn't just build for me; it taught me along the way.
