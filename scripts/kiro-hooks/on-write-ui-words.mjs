#!/usr/bin/env node
// @ts-check
// PostToolUse hook for Kiro Crew: after a write to src/ui or src/editor, check the file for jargon in user-facing text
// and for hard-coded colours outside scripts/kiro-hooks/palette.json. Same rules as .kiro/hooks/ui-words-check.
// Exit 0 when clean or not a UI file; exit 1 with file:line details when something is wrong.
import { readFileSync } from 'node:fs'
import { checkUiFile, isUiFile } from './ui-checks.mjs'
import { logRun, readHookInput, writtenProjectFile } from './runtime.mjs'

const root = process.cwd()
const relative = writtenProjectFile(readHookInput(), root)
if (!isUiFile(relative) || !relative) process.exit(0)

const palette = Object.keys(JSON.parse(readFileSync(new URL('./palette.json', import.meta.url), 'utf8')).colours)
const problems = checkUiFile(readFileSync(`${root}/${relative}`, 'utf8'), relative, palette)

if (problems.length === 0) {
  logRun(root, `ui-words ${relative} -> PASS`)
  console.log(`UI words and colours clean: ${relative}`)
  process.exit(0)
}
logRun(root, `ui-words ${relative} -> FAIL ${problems.length} problem(s)`)
console.error(`UI words check FAILED for ${relative}:`)
for (const p of problems) console.error(`  ${p}`)
process.exit(1)
