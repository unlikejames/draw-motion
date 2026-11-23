# Kiro usage

Counts: steering 7 (2 are manual /commands), specs 1, hooks 6 (IDE hook files; the custom agent also carries 2 CLI hooks), MCP 1 (figma, sign-in pending), custom agents 1

| Name | Type | What it does | Why it mattered |
|---|---|---|---|
| product.md | steering (always) | Product goals, MVP list (item 13: path eye toggle added), rules | Keeps every task on the same product |
| tech.md | steering (always) | Stack, motion maths, export rules (updated for the approved design) | Keeps the engine pure and testable |
| design.md | steering (fileMatch src/{app,editor,ui,templates}) | Look and layout from Figma (Motion Stack eye toggle added) | Matches the UI to the designs |
| documentation.md | steering (always) | Asks for docs updates after each task | Fills the Kiroween write-up as we go |
| motion-engine-export | spec (done: requirements, design, 24 tasks) | Engine, render and export proven on a dev page | Proves the riskiest part first |
| safety.md | steering (always) | Five safety rules: ask before deleting, pushing or leaving the project folder; no global installs; commit after each task | Keeps changes undoable and the machine safe |
| engine-guard | hook (PostFileSave, src/engine) | Runs the engine tests and property tests, explains which property broke | Catches motion-maths bugs the moment they are saved; property tests found 4 real bugs this build |
| export-guard | hook (PostFileSave, src/render and src/export) | Runs the render and export tests, including export-twice determinism | Keeps preview and exported video identical |
| kiro-usage-log | hook (PostFileSave, PostFileCreate, PostFileDelete in .kiro) | Keeps the counts and rows in this file right and adds a line for each change | The Kiro write-up stays true without anyone remembering to update it |
| build-log-on-task | hook (PostFileSave, a spec's tasks.md) | Adds a dated BUILD_LOG line when a task is newly ticked | The build story fills itself in as tasks finish |
| ui-words-check | hook (PostFileSave, src/app, editor, ui, templates; not tests) | Flags banned jargon in UI text and colours that are not in design.md | Keeps the UI plain for people who fear editing software, and on palette |
| accessibility-check | hook (PostFileSave, src/ui and src/editor) | Checks controls have a label, a focus ring and a 44 px target | The design rule "every control, 44px, visible focus" is checked, not hoped for |
| release-check | manual steering (type /release-check) | Runs npm run check, confirms .kiro is not ignored, LICENSE and README run steps exist | One command shows what is missing before submitting |
| end-of-day | manual steering (type /end-of-day) | Reads today's commits and docs and drafts BUILD_LOG, CHALLENGES and KIRO_USAGE entries | Turns the day into write-up text for James to edit |
| draw-motion-dev | custom agent (project copy .kiro/agents/draw-motion-dev.json, user-level copy ~/.kiro/agents/draw-motion-dev.json) with 2 CLI hooks | The build agent. postToolUse: after a write to src/engine, src/render or src/export it runs the matching vitest suite (scripts/kiro-hooks/on-write.mjs). stop: adds any missing task line to docs/BUILD_LOG.md (scripts/kiro-hooks/on-stop.mjs). Each run is logged to kiro-hook-runs.log (git-ignored). | Plain scripts cost no tokens and have unit tests. **Crew runs agent hooks and MCP servers only from user-level agents, so the project copy is the source (it is what the repo shows) and the user-level copy is what runs during the build. Keep them in sync: edit the project copy, then run `node scripts/kiro-hooks/install-user-agent.mjs` (`--check` tells you if they differ).** Status: project copy validates, scripts and the user-level hook commands run correctly when fed a hook's JSON, 29 tests; the user-level file is written by you (the agent may not write ~/.kiro/agents); firing inside a Crew chat not yet confirmed |
| figma (MCP, remote https://mcp.figma.com/mcp) | MCP server in .kiro/settings/mcp.json (and listed in the user-level agent, because Crew loads MCP only from user-level agents) | Lets the agent read Figma screens (frames, colours) | File added by James, no tokens. Not signed in yet; Figma may refuse the sign-in (it admits only allow-listed clients) |
