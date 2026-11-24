---
inclusion: manual
name: end-of-day
description: Draft the day's write-up entries for James to edit. Run it by typing /end-of-day.
---

# End of day (manual: type /end-of-day)

Draft today's entries for the Kiroween write-up. Draft only: show them in chat and do not write the docs files. James edits, then pastes.

1. Read today's work: `git log --since=midnight --stat --oneline`, today's lines in `docs/BUILD_LOG.md`, `docs/DECISIONS.md` and `docs/CHALLENGES.md`, and `git log --since=midnight --stat -- .kiro`.
2. **BUILD_LOG draft:** one dated line per task or change finished today, with its commit hash. Facts only.
3. **CHALLENGES draft:** anything that took several attempts or over 30 minutes today: what went wrong, what a test or tool caught, how it was fixed. Skip anything already in CHALLENGES.md. If nothing qualifies, say so.
4. **KIRO_USAGE draft:** what changed in `.kiro` today (new or edited steering, specs, hooks, MCP) as table rows: name, type, what it does, why it mattered. Include the right counts line.
5. Mark any line you are unsure about with `[check]`.

Keep it short and factual. Never rewrite earlier entries.
