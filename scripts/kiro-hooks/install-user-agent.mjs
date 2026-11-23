#!/usr/bin/env node
// @ts-check
// Makes (or checks) the user-level copy of the draw-motion-dev agent.
//
// Why: Crew runs agent hooks and MCP servers only from user-level agents (~/.kiro/agents).
// The project copy in .kiro/agents is the source and what the repo shows. This script builds the
// user-level copy from it: absolute hook paths, and the Figma server listed in the agent itself.
//
// Run it yourself, from the project folder:
//   node scripts/kiro-hooks/install-user-agent.mjs            write ~/.kiro/agents/draw-motion-dev.json
//   node scripts/kiro-hooks/install-user-agent.mjs --print    show what would be written, write nothing
//   node scripts/kiro-hooks/install-user-agent.mjs --check    exit 0 if the copy is in sync, 1 if not
// Nothing secret is read or written: it refuses an MCP server with a literal header or env value.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { toUserLevelAgent } from './lib.mjs'

const root = process.cwd()
const sourcePath = `${root}/.kiro/agents/draw-motion-dev.json`
const mcpPath = `${root}/.kiro/settings/mcp.json`
const targetDir = `${homedir()}/.kiro/agents`
const targetPath = `${targetDir}/draw-motion-dev.json`

if (!existsSync(sourcePath)) {
  console.error(`Run this from the project folder. Not found: ${sourcePath}`)
  process.exit(2)
}

const project = JSON.parse(readFileSync(sourcePath, 'utf8'))
const mcpServers = existsSync(mcpPath) ? (JSON.parse(readFileSync(mcpPath, 'utf8')).mcpServers ?? {}) : {}

let text
try {
  text = `${JSON.stringify(toUserLevelAgent(project, root, mcpServers), null, 2)}\n`
} catch (e) {
  console.error(`Not written: ${e instanceof Error ? e.message : e}`)
  process.exit(2)
}

if (process.argv.includes('--print')) {
  process.stdout.write(text)
  process.exit(0)
}

if (process.argv.includes('--check')) {
  const current = existsSync(targetPath) ? readFileSync(targetPath, 'utf8') : null
  if (current === text) {
    console.log(`In sync: ${targetPath}`)
    process.exit(0)
  }
  console.error(current === null ? `Missing: ${targetPath}` : `Out of date: ${targetPath}. Run the script without --check.`)
  process.exit(1)
}

mkdirSync(targetDir, { recursive: true })
writeFileSync(targetPath, text)
console.log(`Wrote ${targetPath}`)
console.log('Next: start a NEW chat, pick the draw-motion-dev agent, and press "Turn on" if Crew asks about project hooks.')
