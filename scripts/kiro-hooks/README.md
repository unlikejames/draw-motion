# Hooks for Draw Motion

Two small scripts keep the build honest while Kiro writes code. They run as **hooks on Kiro Crew's Hooks page**. Crew keeps hook settings in its own app data, so the repo cannot hold them; `crew-hooks.json` here is a copy of what is set on that page, so a reader can see exactly what runs.

## The two hooks

| Hook | When it runs | What it does |
|---|---|---|
| **Draw Motion: tests after a write** (`PostToolUse`, no matcher, 180 s) | After every tool call in a Crew chat. Almost all of them do nothing. | `on-write.mjs` checks whether the call was a file write into `src/engine`, `src/render` or `src/export`. If so it runs the matching tests (engine tests, or render and export tests) and writes one line to `kiro-hook-runs.log`. A failing test prints the failure so Kiro fixes it before moving on. |
| **Draw Motion: build log on stop** (`Stop`, no matcher, 60 s) | When Kiro finishes a turn. | `on-stop.mjs` looks for tasks ticked `[x]` in `.kiro/specs/*/tasks.md` that have no line in `docs/BUILD_LOG.md`, and adds the missing lines. It never edits old lines. It logs `nothing to add` when all is in step. |

The scripts filter by path and tool themselves, so the hook settings keep an empty matcher.

## How to set them up (on Kiro Crew)

1. Open the Crew dashboard, then **Hooks**, then **New hook**. Do it twice and copy the fields from `crew-hooks.json`.
2. Use the **full path to node** (`/usr/local/bin/node`, check with `which node`). Crew starts hook commands with a short PATH, so a bare `node` fails with `node: command not found`.
3. Both hooks must be **enabled**. The page then shows a run count and a status for each.

## What a Crew hook receives

Crew sends a small JSON note on stdin: `hook_event_name`, `cwd`, `tool_name` and `tool_response`. There is **no `tool_input`** and no file path field. The tool name is the tool's title (`Write File`, `Replace in File`), and the path is only in the answer text (`Created the /abs/path/file.ts file.`). `lib.mjs` reads it from there. A shell command shows up as a long tool name and is never taken for a file write.

## Files

| File | Job |
|---|---|
| `on-write.mjs` | The PostToolUse script. Runs vitest with the same node that runs the script (no `npx`, which is not on Crew's PATH). |
| `on-stop.mjs` | The Stop script. `--dry-run` only prints what it would add. |
| `lib.mjs`, `lib.d.mts` | Plain functions the two scripts share, with tests in `lib.test.ts`. |
| `crew-hooks.json` | The two hook settings as set on Crew's Hooks page. |
| `install-user-agent.mjs` | For the Kiro CLI custom agent (`.kiro/agents/draw-motion-dev.json`): builds its user-level copy. Not used by Crew chats. |

`kiro-hook-runs.log` (not committed) gets one line per real run. A line made by hand while testing says so in `docs/CHALLENGES.md`.
