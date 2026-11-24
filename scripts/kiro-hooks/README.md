# Hooks for Draw Motion

Two small scripts keep the build honest while Kiro writes code. They run as **hooks on Kiro Crew's Hooks page**. Crew keeps hook settings in its own app data, so the repo cannot hold them; `crew-hooks.json` here is a copy of what is set on that page, so a reader can see exactly what runs.

## The four hooks

| Hook | When it runs | What it does |
|---|---|---|
| **Draw Motion: tests after a write** (`PostToolUse`, no matcher, 180 s) | After every tool call in a Crew chat. Almost all of them do nothing. | `on-write.mjs` checks whether the call was a file write into `src/engine`, `src/render` or `src/export`. If so it runs the matching tests (engine tests, or render and export tests) and writes one line to `kiro-hook-runs.log`. A failing test prints the failure so Kiro fixes it before moving on. |
| **Draw Motion: build log on stop** (`Stop`, no matcher, 60 s) | When Kiro finishes a turn. | `on-stop.mjs` looks for tasks ticked `[x]` in `.kiro/specs/*/tasks.md` that have no line in `docs/BUILD_LOG.md`, and adds the missing lines. It never edits old lines. It logs `nothing to add` when all is in step. |

| **Draw Motion: UI words and colours after a UI write** (`PostToolUse`, no matcher, 30 s) | After every tool call; acts only on a file written in `src/ui` or `src/editor` (not tests). | `on-write-ui-words.mjs` checks the file for jargon in text on screen (keyframe, timeline, easing, Bézier, layer, track, interpolation) and for hard-coded colours that are not in `palette.json`. A problem prints `file:line` details and the hook exits 1. It logs one line either way. |
| **Draw Motion: accessibility tests after a UI write** (`PostToolUse`, no matcher, 150 s) | Same trigger. | `on-write-a11y.mjs` runs the accessibility tests (`src/editor/accessibility.test.tsx`, `src/ui/ui.test.tsx` and any test named accessib* or a11y*) with the running node. About 4 seconds. It logs one line and exits 1 with the failing lines when a test fails. |

The scripts filter by path and tool themselves, so the hook settings keep an empty matcher.

`palette.json` lists the hex colours the UI may use, each with its source (steering `design.md` or a Figma node). A new colour is added there, with its Figma node, in the same change.

## How to set them up (on Kiro Crew)

1. Open the Crew dashboard, then **Hooks**, then **New hook**. Do it twice and copy the fields from `crew-hooks.json`.
2. Use the **full path to node** (`/usr/local/bin/node`, check with `which node`). Crew starts hook commands with a short PATH, so a bare `node` fails with `node: command not found`.
3. Both hooks must be **enabled**. The page then shows a run count and a status for each.

## The six Kiro editor hooks and what does the same job in Crew

The files in `.kiro/hooks/` are for the Kiro editor app, which runs them as an AI agent when a file is saved. Crew does not run them. They stay as they are. Crew runs plain scripts instead:

| Kiro editor hook (`.kiro/hooks/`) | What it does | Crew hook that does the same job |
|---|---|---|
| `engine-guard` | After a save in `src/engine`, runs the engine tests and explains which property broke. | **tests after a write** (`on-write.mjs`, engine tests). It prints the failing test; it does not explain it in words. |
| `export-guard` | After a save in `src/render` or `src/export`, runs those tests, including the export determinism test. | **tests after a write** (`on-write.mjs`, render and export tests). |
| `build-log-on-task` | When a task is newly ticked, adds a line to `docs/BUILD_LOG.md`. | **build log on stop** (`on-stop.mjs`). It runs at the end of a turn, not on saving `tasks.md`. |
| `ui-words-check` | After a save in the UI folders, flags jargon and colours outside the palette. | **UI words and colours after a UI write** (`on-write-ui-words.mjs`). |
| `accessibility-check` | After a save in `src/ui` or `src/editor`, checks labels, focus ring and 44 px targets. | **accessibility tests after a UI write** (`on-write-a11y.mjs`), which runs the tests that check those things. |
| `kiro-usage-log` | When anything in `.kiro` changes, keeps the counts and rows in `docs/KIRO_USAGE.md` right. | Kiro editor only. It writes sentences, which a plain script cannot do. |

## What a Crew hook receives

Crew sends a small JSON note on stdin: `hook_event_name`, `cwd`, `tool_name` and `tool_response`. There is **no `tool_input`** and no file path field. The tool name is the tool's title (`Write File`, `Replace in File`), and the path is only in the answer text (`Created the /abs/path/file.ts file.`). `lib.mjs` reads it from there. A shell command shows up as a long tool name and is never taken for a file write.

## Files

| File | Job |
|---|---|
| `on-write.mjs` | The PostToolUse script. Runs vitest with the same node that runs the script (no `npx`, which is not on Crew's PATH). |
| `on-stop.mjs` | The Stop script. `--dry-run` only prints what it would add. |
| `on-write-ui-words.mjs`, `on-write-a11y.mjs` | The two UI scripts. Their rules are in `ui-checks.mjs`; shared plumbing is in `runtime.mjs`. |
| `ui-checks.mjs`, `palette.json` | The jargon and colour rules as plain functions, and the allowed colours. Tests in `ui-checks.test.ts` (with `fixtures/project`, a tiny fake project). |
| `lib.mjs`, `lib.d.mts`, `runtime.mjs` | Plain functions and plumbing the scripts share, with tests in `lib.test.ts`. |
| `crew-hooks.json` | The two hook settings as set on Crew's Hooks page. |
| `install-user-agent.mjs` | For the Kiro CLI custom agent (`.kiro/agents/draw-motion-dev.json`): builds its user-level copy. Not used by Crew chats. |

`kiro-hook-runs.log` (not committed) gets one line per real run. A line made by hand while testing says so in `docs/CHALLENGES.md`.
