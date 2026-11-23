import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import {
  isWriteTool,
  logLine,
  missingBuildLogLines,
  parseTasks,
  pathFromToolInput,
  suiteFor,
  summarizeVitest,
  toProjectPath,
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
