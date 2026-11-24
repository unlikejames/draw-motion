#!/usr/bin/env node
// @ts-check
// PostToolUse hook for Kiro Crew: after a write to src/ui or src/editor, run the accessibility tests
// (every test file named accessib* or a11y*, and src/ui/ui.test.tsx) with the same node that runs this script.
// Same job as .kiro/hooks/accessibility-check, as real tests. Exit 0 on pass, exit 1 with the failing lines.
import { existsSync, readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { summarizeVitest } from './lib.mjs'
import { accessibilityTests } from './ui-checks.mjs'
import { logRun, readHookInput, writtenProjectFile } from './runtime.mjs'

const root = process.cwd()
const relative = writtenProjectFile(readHookInput(), root)
if (!relative || !/^src\/(ui|editor)\//.test(relative) || !/\.(tsx?|css)$/.test(relative)) process.exit(0)

/** @param {string} dir @returns {string[]} */
const testFiles = (dir) =>
  existsSync(`${root}/${dir}`)
    ? readdirSync(`${root}/${dir}`, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? testFiles(`${dir}/${e.name}`) : /\.test\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []))
    : []
const tests = accessibilityTests([...testFiles('src/ui'), ...testFiles('src/editor')])
if (tests.length === 0) process.exit(0)

// Crew starts hooks with a short PATH (no node, no npx), so use the running node and the project's vitest.
const vitest = `${root}/node_modules/vitest/vitest.mjs`
const run = existsSync(vitest)
  ? spawnSync(process.execPath, [vitest, 'run', ...tests], { cwd: root, encoding: 'utf8', timeout: 120000 })
  : spawnSync('npx', ['vitest', 'run', ...tests], { cwd: root, encoding: 'utf8', timeout: 120000 })
const { passed, summary, failures } = summarizeVitest(`${run.stdout ?? ''}\n${run.stderr ?? ''}`)
logRun(root, `a11y ${relative} -> ${passed ? 'PASS' : 'FAIL'} ${summary}`)

if (passed) {
  console.log(`Accessibility tests pass (${tests.length} file(s)): ${summary}`)
  process.exit(0)
}
console.error(`Accessibility tests FAILED after a write to ${relative}.`)
console.error(summary)
for (const line of failures) console.error(line)
process.exit(1)
