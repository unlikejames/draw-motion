---
inclusion: always
---

# Keep the build documented (for the Kiroween write-up)

After every task you finish:
1. Add a dated line to `docs/BUILD_LOG.md`: what changed and which spec task it was.
2. If you created or changed anything in `.kiro/` (spec, steering file, hook, MCP config, custom agent), add or update its row in `docs/KIRO_USAGE.md` with: name, type, what it does, and why it mattered. Keep the counts at the top correct.
3. If you chose between options, add an entry to `docs/DECISIONS.md` (options, choice, why).
4. If something took several attempts or more than 30 minutes, add it to `docs/CHALLENGES.md`, including what you got wrong and how it was fixed.

If a file in `docs/` does not exist yet, create it first (BUILD_LOG.md, KIRO_USAGE.md, DECISIONS.md, CHALLENGES.md).

Keep entries short and factual. Never delete earlier entries.
