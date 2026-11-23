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
