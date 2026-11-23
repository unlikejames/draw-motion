# Kiro usage

Counts: steering 7 (2 are manual /commands), specs 1, hooks 6, MCP 0, custom agents 0

| Name | Type | What it does | Why it mattered |
|---|---|---|---|
| product.md | steering (always) | Product goals, MVP list (item 13: path eye toggle added), rules | Keeps every task on the same product |
| tech.md | steering (always) | Stack, motion maths, export rules (updated for the approved design) | Keeps the engine pure and testable |
| design.md | steering (fileMatch src/{app,editor,ui,templates}) | Look and layout from Figma (Motion Stack eye toggle added) | Matches the UI to the designs |
| documentation.md | steering (always) | Asks for docs updates after each task | Fills the Kiroween write-up as we go |
| motion-engine-export | spec (done: requirements, design, 24 tasks) | Engine, render and export proven on a dev page | Proves the riskiest part first |
| safety.md | steering (always) | Five safety rules: ask before deleting, pushing or leaving the project folder; no global installs; commit after each task | Keeps changes undoable and the machine safe |
| engine-guard | hook (PostFileSave, src/engine) | Runs the engine tests and property tests, explains which property broke | Catches motion-maths bugs the moment they are saved; property tests found 5 real bugs this build |
| export-guard | hook (PostFileSave, src/render and src/export) | Runs the render and export tests, including export-twice determinism | Keeps preview and exported video identical |
| kiro-usage-log | hook (PostFileSave, PostFileCreate, PostFileDelete in .kiro) | Keeps the counts and rows in this file right and adds a line for each change | The Kiro write-up stays true without anyone remembering to update it |
| build-log-on-task | hook (PostFileSave, a spec's tasks.md) | Adds a dated BUILD_LOG line when a task is newly ticked | The build story fills itself in as tasks finish |
| ui-words-check | hook (PostFileSave, src/app, editor, ui, templates; not tests) | Flags banned jargon in UI text and colours that are not in design.md | Keeps the UI plain for people who fear editing software, and on palette |
| accessibility-check | hook (PostFileSave, src/ui and src/editor) | Checks controls have a label, a focus ring and a 44 px target | The design rule "every control, 44px, visible focus" is checked, not hoped for |
| release-check | manual steering (type /release-check) | Runs npm run check, confirms .kiro is not ignored, LICENSE and README run steps exist | One command shows what is missing before submitting |
| end-of-day | manual steering (type /end-of-day) | Reads today's commits and docs and drafts BUILD_LOG, CHALLENGES and KIRO_USAGE entries | Turns the day into write-up text for James to edit |
