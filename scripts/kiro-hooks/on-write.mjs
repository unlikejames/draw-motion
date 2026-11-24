#!/usr/bin/env node
// @ts-check
// postToolUse hook (draw-motion-dev agent): after a write to src/engine, src/render or src/export,
// run the matching vitest suite. Reads the hook's JSON from stdin. Exit 1 shows the failure details.
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { isWriteTool, logLine, pathFromToolInput, suiteFor, summarizeVitest, toProjectPath } from './lib.mjs'

const root = process.cwd()
const logFile = `${root}/kiro-hook-runs.log`
const log = (/** @type {string} */ detail) => appendFileSync(logFile, logLine(new Date().toISOString(), 'postToolUse', detail))

/** @type {any} */
let input = {}
try {
  input = JSON.parse(readFileSync(0, 'utf8'))
} catch {
  // No usable stdin: nothing to do.
}

if (!isWriteTool(input.tool_name)) process.exit(0)
const file = pathFromToolInput(input)
const relative = file ? toProjectPath(file, root) : null
const suite = suiteFor(relative)
if (!suite) process.exit(0)

// Crew runs hooks with a short PATH (no `node`, no `npx`), so run vitest with the same node that runs this script.
const vitest = `${root}/node_modules/vitest/vitest.mjs`
const run = existsSync(vitest)
  ? spawnSync(process.execPath, [vitest, ...suite.args.slice(1)], { cwd: root, encoding: 'utf8', timeout: 180000 })
  : spawnSync('npx', suite.args, { cwd: root, encoding: 'utf8', timeout: 180000 })
const { passed, summary, failures } = summarizeVitest(`${run.stdout ?? ''}\n${run.stderr ?? ''}`)
log(`${input.tool_name} ${relative} -> ${suite.name} ${passed ? 'PASS' : 'FAIL'} ${summary}`)

if (passed) {
  console.log(`${suite.name} tests pass: ${summary}`)
  process.exit(0)
}
console.error(`${suite.name} tests FAILED after a write to ${relative}.`)
console.error(summary)
for (const line of failures) console.error(line)
process.exit(1)
