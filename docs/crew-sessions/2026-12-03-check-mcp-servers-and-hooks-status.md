# Check MCP Servers and Hooks Status

| Field | Value |
| --- | --- |
| Agent | draw-motion-dev |
| Exported | 2026-12-03T21:28:58.860517+00:00 |
| Approval policy | interactive |
| Workspace | default |
| Project | [redacted-path] |
| Produced by | kirocrew/0.14.0 |
| Messages | 2 |

---

## User — 2026-11-23T16:48:01.778241+00:00

Quick check only, don't change files: which MCP servers are loaded in this chat (is figma there?), and are this project's agent hooks turned on?

---

## Assistant — 2026-11-23T16:48:59.098390+00:00

**MCP servers:** none are loaded in this chat. I have no Figma tools. The file `.kiro/settings/mcp.json` now lists `figma`, but this chat started before that. Open a new chat and click Authorize.

**Hooks:** I can't confirm they're on. The agent file `.kiro/agents/draw-motion-dev.json` defines both hooks (`postToolUse` and `stop`). The last log line in `kiro-hook-runs.log` is from 16:08 today. That looks like an earlier manual run, so nothing has fired from this chat. Choose `draw-motion-dev` in a new chat and press Turn on.
