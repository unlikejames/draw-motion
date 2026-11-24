import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import {
  isWriteTool,
  logLine,
  missingBuildLogLines,
  parseTasks,
  pathFromToolInput,
  pathFromToolResponse,
  suiteFor,
  summarizeVitest,
  toProjectPath,
  toUserLevelAgent,
} from './lib.mjs'

const ROOT = '/Users/hi/Documents/Kiroween draw motion'

describe('isWriteTool', () => {
  it('accepts write tools by their kiro-cli and Crew names', () => {
    for (const name of ['fs_write', 'write', 'str_replace', 'create_file', 'edit_file', 'fs_append']) expect(isWriteTool(name)).toBe(true)
  })

  it('ignores reads and everything else', () => {
    for (const name of ['read_file', 'fs_read', 'grep_search', 'execute_bash', 'shell', 'list_directory', 'overwrite', undefined, 42]) {
      expect(isWriteTool(name)).toBe(false)
    }
  })
})

describe('pathFromToolInput', () => {
  it('finds the path under the usual keys', () => {
    expect(pathFromToolInput({ tool_input: { path: 'src/engine/a.ts' } })).toBe('src/engine/a.ts')
    expect(pathFromToolInput({ tool_input: { file_path: '/x/y.ts' } })).toBe('/x/y.ts')
    expect(pathFromToolInput({ tool_input: { paths: ['src/render/r.ts'] } })).toBe('src/render/r.ts')
  })

  it('returns null when there is no path', () => {
    expect(pathFromToolInput({})).toBeNull()
    expect(pathFromToolInput({ tool_input: { command: 'ls' } })).toBeNull()
    expect(pathFromToolInput(null)).toBeNull()
    expect(pathFromToolInput({ tool_input: { path: '' } })).toBeNull()
  })
})

describe('toProjectPath', () => {
  it('makes absolute paths relative to the project', () => {
    expect(toProjectPath(`${ROOT}/src/engine/path.ts`, ROOT)).toBe('src/engine/path.ts')
    expect(toProjectPath(`${ROOT}/src/engine/path.ts`, `${ROOT}/`)).toBe('src/engine/path.ts')
  })

  it('keeps relative paths and drops ./', () => {
    expect(toProjectPath('src/export/mp4.ts', ROOT)).toBe('src/export/mp4.ts')
    expect(toProjectPath('./src/export/mp4.ts', ROOT)).toBe('src/export/mp4.ts')
  })

  it('refuses anything outside the project', () => {
    expect(toProjectPath('/etc/hosts', ROOT)).toBeNull()
    expect(toProjectPath('../elsewhere/x.ts', ROOT)).toBeNull()
    expect(toProjectPath(`${ROOT}-copy/src/engine/a.ts`, ROOT)).toBeNull()
    expect(toProjectPath(ROOT, ROOT)).toBeNull()
  })

  it('[PBT] a path inside the project always comes back relative and without ..', () => {
    const segment = fc.stringMatching(/^[a-z0-9]{1,8}$/)
    fc.assert(
      fc.property(fc.array(segment, { minLength: 1, maxLength: 5 }), (parts) => {
        const rel = toProjectPath(`${ROOT}/${parts.join('/')}`, ROOT)
        return rel === parts.join('/')
      }),
    )
  })
})

describe('suiteFor', () => {
  it('runs the engine suite for src/engine', () => {
    expect(suiteFor('src/engine/path.ts')).toEqual({ name: 'engine', args: ['vitest', 'run', 'src/engine'] })
    expect(suiteFor('src/engine/path.test.ts')?.name).toBe('engine')
  })

  it('runs the render and export suites together for either folder', () => {
    for (const file of ['src/render/renderScene.ts', 'src/export/mp4.ts', 'src/export/mp4.test.ts']) {
      expect(suiteFor(file)).toEqual({ name: 'render-export', args: ['vitest', 'run', 'src/render', 'src/export'] })
    }
  })

  it('runs nothing for other files', () => {
    for (const file of ['src/app/dev/DevPage.tsx', 'src/ui/ui.css', 'docs/BUILD_LOG.md', 'src/engine/notes.md', 'src/enginex/a.ts', null]) {
      expect(suiteFor(file)).toBeNull()
    }
  })
})

describe('summarizeVitest', () => {
  const ansi = (s: string) => `\u001b[32m${s}\u001b[39m`

  it('reads a passing run', () => {
    const out = ` ${ansi('Test Files')} 11 passed (11)\n      ${ansi('Tests')}  131 passed (131)\n`
    expect(summarizeVitest(out)).toEqual({ passed: true, summary: 'Test Files 11 passed (11) | Tests  131 passed (131)', failures: [] })
  })

  it('reads a failing property test and keeps the lines that explain it', () => {
    const out = [
      ' FAIL  src/engine/path.test.ts > pointAt > [PBT] stays on the path',
      'Error: Property failed after 3 tests',
      '{ seed: 1216484058, path: "2:0" }',
      'Counterexample: [[{"x":0,"y":0}],0.5]',
      'Shrunk 30 time(s)',
      ' Test Files  1 failed | 10 passed (11)',
      '      Tests  1 failed | 130 passed (131)',
    ].join('\n')
    const result = summarizeVitest(out)
    expect(result.passed).toBe(false)
    expect(result.failures.some((l) => l.startsWith('Counterexample'))).toBe(true)
    expect(result.failures.some((l) => l.includes('seed'))).toBe(true)
    expect(result.summary).toContain('1 failed')
  })

  it('does not call an empty or unreadable run a pass', () => {
    expect(summarizeVitest('').passed).toBe(false)
    expect(summarizeVitest('').summary).toBe('no test summary found')
    expect(summarizeVitest('command not found: npx').passed).toBe(false)
  })
})

describe('parseTasks and missingBuildLogLines', () => {
  const tasks = [
    '## Phase 1',
    '- [x] 1. Project setup. Vite + React. Done when it builds.',
    '  - Covers: R1.',
    '- [x] 2. Engine types. Path lookup.',
    '- [ ] 3. Feels. Not done yet.',
    '- [X] 4. Timeline. Capital X counts as ticked.',
  ].join('\n')

  it('reads numbers, titles and ticks', () => {
    expect(parseTasks(tasks)).toEqual([
      { number: 1, title: 'Project setup', ticked: true },
      { number: 2, title: 'Engine types', ticked: true },
      { number: 3, title: 'Feels', ticked: false },
      { number: 4, title: 'Timeline', ticked: true },
    ])
  })

  it('adds a line only for ticked tasks the log does not mention yet', () => {
    const log = '- 2026-11-23: Task 1 (project setup) done.\n'
    expect(missingBuildLogLines(tasks, log, '2026-11-24', () => null)).toEqual([
      '- 2026-11-24: Task 2 done (Engine types), commit pending',
      '- 2026-11-24: Task 4 done (Timeline), commit pending',
    ])
  })

  it('uses the commit hash when there is one', () => {
    const lines = missingBuildLogLines(tasks, '', '2026-11-24', (n) => (n === 2 ? 'abc1234' : null))
    expect(lines[1]).toBe('- 2026-11-24: Task 2 done (Engine types), commit abc1234')
  })

  it('does not mistake Task 1 for Task 12 or the other way round', () => {
    const md = '- [x] 12. Render. Text.\n- [x] 1. Setup. Text.'
    expect(missingBuildLogLines(md, '- Task 12 done\n', 'd', () => null)).toEqual(['- d: Task 1 done (Setup), commit pending'])
    expect(missingBuildLogLines(md, '- Task 1 done\n', 'd', () => null)).toEqual(['- d: Task 12 done (Render), commit pending'])
  })

  it('[PBT] adds nothing once every ticked task is logged, and never adds an unticked task', () => {
    const task = fc.record({ number: fc.integer({ min: 1, max: 60 }), ticked: fc.boolean() })
    fc.assert(
      fc.property(fc.uniqueArray(task, { selector: (t) => t.number, maxLength: 12 }), (list) => {
        const md = list.map((t) => `- [${t.ticked ? 'x' : ' '}] ${t.number}. Task title. Text.`).join('\n')
        const first = missingBuildLogLines(md, '', 'd', () => null)
        const log = first.join('\n')
        const second = missingBuildLogLines(md, log, 'd', () => null)
        return first.length === list.filter((t) => t.ticked).length && second.length === 0
      }),
    )
  })
})

describe('logLine', () => {
  it('ends with a newline and joins the parts', () => {
    expect(logLine('2026-11-23T10:00:00Z', 'stop', 'nothing to add')).toBe('2026-11-23T10:00:00Z stop nothing to add\n')
    expect(logLine('t', 'postToolUse', '')).toBe('t postToolUse\n')
  })
})

describe('toUserLevelAgent', () => {
  const project = {
    name: 'draw-motion-dev',
    description: 'Build agent.',
    prompt: 'Prompt.',
    tools: ['*'],
    includeMcpJson: true,
    hooks: {
      postToolUse: [{ matcher: '*', command: 'node scripts/kiro-hooks/on-write.mjs', timeout_ms: 180000 }],
      stop: [{ command: 'node scripts/kiro-hooks/on-stop.mjs' }],
    },
  }
  const figma = { figma: { url: 'https://mcp.figma.com/mcp' } }

  it('makes hook commands absolute (quoted, because the path has spaces) and cd into the project', () => {
    const out = toUserLevelAgent(project, ROOT, figma) as { hooks: Record<string, { command: string; matcher?: string; timeout_ms?: number }[]> }
    expect(out.hooks.postToolUse[0]).toEqual({
      matcher: '*',
      command: `cd "${ROOT}" && node "${ROOT}/scripts/kiro-hooks/on-write.mjs"`,
      timeout_ms: 180000,
    })
    expect(out.hooks.stop[0].command).toBe(`cd "${ROOT}" && node "${ROOT}/scripts/kiro-hooks/on-stop.mjs"`)
  })

  it('lists the Figma server in the agent and drops includeMcpJson', () => {
    const out = toUserLevelAgent(project, ROOT, figma)
    expect(out.mcpServers).toEqual(figma)
    expect('includeMcpJson' in out).toBe(false)
  })

  it('keeps everything else as it is, so the two copies stay in step', () => {
    const out = toUserLevelAgent(project, ROOT, figma)
    expect(out.name).toBe('draw-motion-dev')
    expect(out.prompt).toBe(project.prompt)
    expect(out.tools).toEqual(project.tools)
    expect(String(out.description)).toContain(project.description)
    expect(String(out.description)).toContain('install-user-agent.mjs')
  })

  it('does not change the project copy it was given', () => {
    const before = JSON.stringify(project)
    toUserLevelAgent(project, ROOT, figma)
    expect(JSON.stringify(project)).toBe(before)
  })

  it('accepts an MCP server whose secrets are ${VAR} references', () => {
    const ok = { render: { url: 'https://x.test/mcp', headers: { Authorization: 'Bearer ${RENDER_API_KEY}' }, env: { KEY: '${env:KEY}' } } }
    expect(() => toUserLevelAgent(project, ROOT, ok)).not.toThrow()
  })

  it('refuses a literal secret in headers or env', () => {
    expect(() => toUserLevelAgent(project, ROOT, { a: { url: 'https://x.test', headers: { Authorization: 'Bearer abc123' } } })).toThrow(/literal value in headers\.Authorization/)
    expect(() => toUserLevelAgent(project, ROOT, { a: { command: 'x', env: { TOKEN: 'sk-live-1' } } })).toThrow(/literal value in env\.TOKEN/)
  })

  it('refuses a hook it cannot make absolute, and a relative root', () => {
    const odd = { ...project, hooks: { stop: [{ command: 'bash run.sh' }] } }
    expect(() => toUserLevelAgent(odd, ROOT, figma)).toThrow(/cannot make it absolute/)
    expect(() => toUserLevelAgent(project, 'relative/dir', figma)).toThrow(/absolute/)
    expect(() => toUserLevelAgent({}, ROOT, figma)).toThrow(/no name/)
  })

  it('works on the real project agent file', async () => {
    const real = JSON.parse((await import('../../.kiro/agents/draw-motion-dev.json?raw')).default)
    const out = toUserLevelAgent(real, ROOT, figma) as { hooks: Record<string, { command: string }[]> }
    for (const entries of Object.values(out.hooks)) {
      for (const entry of entries) expect(entry.command).toMatch(new RegExp(`^cd "${ROOT}" && node "${ROOT}/scripts/kiro-hooks/[a-z-]+\\.mjs"$`))
    }
    expect(Object.keys(out.hooks).sort()).toEqual(Object.keys(real.hooks).sort())
  })

  it('[PBT] any absolute project folder gives commands that start with cd into it and never contain a relative script path', () => {
    const segment = fc.stringMatching(/^[A-Za-z0-9 _-]{1,10}$/)
    fc.assert(
      fc.property(fc.array(segment, { minLength: 1, maxLength: 4 }), (parts) => {
        const root = `/${parts.join('/')}`
        const out = toUserLevelAgent(project, root, figma) as { hooks: Record<string, { command: string }[]> }
        return Object.values(out.hooks).every((entries) =>
          entries.every((e) => e.command.startsWith(`cd "${root}" && node "${root}/scripts/`) && !/node scripts\//.test(e.command)),
        )
      }),
    )
  })
})

describe('what Crew\'s Hooks page really sends (no tool_input; the title as the tool name; the path in the answer text)', () => {
  const write = { hook_event_name: 'PostToolUse', cwd: '/', tool_name: 'Write File', tool_response: { output: '{"message": "Created the /Users/hi/Documents/Kiroween draw motion/src/render/playback.ts file."}' } }

  it('knows the titles of the file tools, and not a shell command', () => {
    for (const name of ['Write File', 'Replace in File', 'Append to File']) expect(isWriteTool(name)).toBe(true)
    for (const name of ['Read File', 'Run Command', 'Search Files']) expect(isWriteTool(name)).toBe(false)
    expect(isWriteTool('cd "/x" && python3 - <<\'E\'\nwrite()\nE')).toBe(false)
    expect(isWriteTool('echo write something into a file with a long command line here')).toBe(false)
  })

  it('finds the file in the answer text', () => {
    expect(pathFromToolInput(write)).toBe('/Users/hi/Documents/Kiroween draw motion/src/render/playback.ts')
    expect(pathFromToolResponse(write)).toBe('/Users/hi/Documents/Kiroween draw motion/src/render/playback.ts')
    expect(pathFromToolResponse({ tool_response: 'Replaced text in /a/b/src/engine/x.ts' })).toBe('/a/b/src/engine/x.ts')
    expect(pathFromToolResponse({ tool_response: { output: 'nothing here' } })).toBeNull()
    expect(pathFromToolResponse({})).toBeNull()
  })

  it('so a write to src/render picks the render and export tests, and a write elsewhere picks none', () => {
    const root = '/Users/hi/Documents/Kiroween draw motion'
    const rel = toProjectPath(pathFromToolInput(write) ?? '', root)
    expect(suiteFor(rel)?.name).toBe('render-export')
    expect(suiteFor(toProjectPath('/Users/hi/Documents/Kiroween draw motion/docs/BUILD_LOG.md', root))).toBeNull()
  })
})
