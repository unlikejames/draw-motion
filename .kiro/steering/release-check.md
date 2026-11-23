---
inclusion: manual
name: release-check
description: Submission readiness check. Run it by typing /release-check.
---

# Release check (manual: type /release-check)

Check the project is ready to submit. Run each step, then report what is missing.

1. Run `npm run check` (lint, tests, build). Report the test count and any failure.
2. Confirm `.kiro` is NOT ignored: run `git check-ignore -v .kiro .kiro/steering .kiro/specs .kiro/hooks` (no output means not ignored) and read `.gitignore`. Also confirm `git ls-files .kiro` lists steering, specs and hooks.
3. Confirm a `LICENSE` file exists at the project root (any common name: LICENSE, LICENSE.md, LICENSE.txt).
4. Confirm `README.md` exists and has run instructions: install (`npm install`), start (`npm run dev`), test (`npm run test`), build (`npm run build`).
5. Confirm `git status` is clean and the last commit is on the branch to submit.

Report as a short table: item, OK or MISSING, and the one-line fix for each MISSING. Do not create or change files unless asked.
