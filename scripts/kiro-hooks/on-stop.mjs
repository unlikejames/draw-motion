#!/usr/bin/env node
// @ts-check
// stop hook (draw-motion-dev agent): when the agent finishes a turn, make sure every ticked task
// in a spec's tasks.md has a line in docs/BUILD_LOG.md. Adds the missing lines and never edits old ones.
// Use --dry-run to only print what it would add.
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { logLine, missingBuildLogLines } from './lib.mjs'

const root = process.cwd()
const dryRun = process.argv.includes('--dry-run')
const buildLogPath = `${root}/docs/BUILD_LOG.md`
const specsDir = `${root}/.kiro/specs`
const log = (/** @type {string} */ detail) => appendFileSync(`${root}/kiro-hook-runs.log`, logLine(new Date().toISOString(), 'stop', detail))

if (!existsSync(buildLogPath) || !existsSync(specsDir)) process.exit(0)

const commitFor = (/** @type {number} */ n) => {
  const r = spawnSync('git', ['log', '-1', '--format=%h', '--grep', `^Task ${n}:`], { cwd: root, encoding: 'utf8' })
  const hash = (r.stdout ?? '').trim()
  return hash || null
}

const date = new Date().toISOString().slice(0, 10)
let buildLog = readFileSync(buildLogPath, 'utf8')
/** @type {string[]} */
const added = []
for (const spec of readdirSync(specsDir)) {
  const tasksPath = `${specsDir}/${spec}/tasks.md`
  if (!existsSync(tasksPath)) continue
  const lines = missingBuildLogLines(readFileSync(tasksPath, 'utf8'), buildLog, date, commitFor)
  for (const line of lines) buildLog += `${line}\n` // so two specs never add the same task twice
  added.push(...lines)
}

if (added.length === 0) {
  if (!dryRun) log('nothing to add to BUILD_LOG')
  console.log('Build log is up to date.')
  process.exit(0)
}
if (dryRun) {
  console.log(`Would add ${added.length} line(s):\n${added.join('\n')}`)
  process.exit(0)
}
appendFileSync(buildLogPath, added.map((l) => `${l}\n`).join(''))
log(`added ${added.length} line(s) to BUILD_LOG`)
console.log(`Added ${added.length} line(s) to docs/BUILD_LOG.md:\n${added.join('\n')}`)
