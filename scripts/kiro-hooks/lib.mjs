// @ts-check
// Logic for the Kiro CLI agent hooks in .kiro/agents/draw-motion-dev.json.
// Plain functions, no side effects, so they can be tested. The two entry scripts do the I/O.

/** Tool names that change a file. Covers kiro-cli's own names (fs_write, write) and str_replace. */
const WRITE_TOOL = /(^|_|-)(write|replace|edit|create|append|patch|insert)(_|-|$)/i

/**
 * @param {unknown} name
 * @returns {boolean}
 */
export function isWriteTool(name) {
  if (typeof name !== 'string') return false
  // Crew's Hooks page names a tool by its title ("Write File", "Replace in File"), and a shell call by its command text.
  // A title is short and has no line break; a long or multi-line name is a shell command, never a file write.
  if (name.length > 40 || name.includes('\n')) return false
  return WRITE_TOOL.test(name.replace(/\s+/g, '_'))
}

/**
 * Finds the file a write tool touched in the hook's stdin JSON.
 * @param {any} input
 * @returns {string | null}
 */
export function pathFromToolInput(input) {
  const toolInput = input && typeof input === 'object' ? input.tool_input : undefined
  if (!toolInput || typeof toolInput !== 'object') return pathFromToolResponse(input)
  for (const key of ['path', 'file_path', 'filePath', 'target_file', 'file']) {
    const value = toolInput[key]
    if (typeof value === 'string' && value) return value
  }
  if (Array.isArray(toolInput.paths) && typeof toolInput.paths[0] === 'string') return toolInput.paths[0]
  return null
}

/**
 * Crew's Hooks page sends no `tool_input`; the file's path is in the tool's answer text instead
 * ("Created the /abs/path/file.ts file."). Takes the first absolute path with a code-file ending.
 * @param {any} input
 * @returns {string | null}
 */
export function pathFromToolResponse(input) {
  const response = input && typeof input === 'object' ? input.tool_response : undefined
  const text = typeof response === 'string' ? response : response && typeof response === 'object' && typeof response.output === 'string' ? response.output : ''
  // A path may hold spaces ("Kiroween draw motion"), so read up to the first code-file ending, not to the first space.
  const found = /(?<![A-Za-z0-9])(\/[^"'\\\n]+?\.(?:tsx?|mts|mjs|css|md|json|html|svg))(?![A-Za-z0-9])/.exec(text)
  return found ? (found[1] ?? null) : null
}

/**
 * Turns a path into a project-relative path with forward slashes.
 * Returns null when the file is outside the project.
 * @param {string} file
 * @param {string} root
 * @returns {string | null}
 */
export function toProjectPath(file, root) {
  const clean = (/** @type {string} */ p) => p.replace(/\\/g, '/').replace(/\/+$/, '')
  const base = clean(root)
  const f = clean(file)
  const isAbsolute = f.startsWith('/') || /^[A-Za-z]:\//.test(f)
  if (!isAbsolute) return f.startsWith('./') ? f.slice(2) : f.startsWith('../') ? null : f
  if (f === base || !f.startsWith(base + '/')) return null
  return f.slice(base.length + 1)
}

/** The test suites to run after a write, by folder. */
export const SUITES = [
  { name: 'engine', pattern: /^src\/engine\/.+\.tsx?$/, args: ['vitest', 'run', 'src/engine'] },
  { name: 'render-export', pattern: /^src\/(render|export)\/.+\.tsx?$/, args: ['vitest', 'run', 'src/render', 'src/export'] },
]

/**
 * @param {string | null} relativePath
 * @returns {{ name: string, args: string[] } | null}
 */
export function suiteFor(relativePath) {
  if (!relativePath) return null
  const hit = SUITES.find((s) => s.pattern.test(relativePath))
  return hit ? { name: hit.name, args: hit.args } : null
}

/**
 * Reads vitest output: did it pass, a one-line summary, and the lines that explain a failure.
 * @param {string} output
 * @returns {{ passed: boolean, summary: string, failures: string[] }}
 */
export function summarizeVitest(output) {
  const text = output.replace(/\u001b\[[0-9;]*m/g, '')
  const lines = text.split('\n').map((l) => l.trim())
  const tests = lines.find((l) => /^Tests\s/.test(l)) ?? ''
  const files = lines.find((l) => /^Test Files\s/.test(l)) ?? ''
  const failures = lines.filter((l) => /^(FAIL|×)|Counterexample|Shrunk|seed:|AssertionError|Error:/.test(l)).slice(0, 12)
  const passed = /\bpassed\b/.test(tests) && !/\bfailed\b/.test(tests) && !/\bfailed\b/.test(files)
  const summary = [files, tests].filter(Boolean).join(' | ') || 'no test summary found'
  return { passed, summary, failures }
}

/**
 * Tasks in a spec's tasks.md: "- [x] 12. Render function. ..." gives number 12, title "Render function".
 * @param {string} markdown
 * @returns {{ number: number, title: string, ticked: boolean }[]}
 */
export function parseTasks(markdown) {
  const tasks = []
  for (const line of markdown.split('\n')) {
    const m = /^- \[([ xX])\] (\d+)\. ([^.]+)\./.exec(line)
    if (m) tasks.push({ number: Number(m[2]), title: m[3].trim(), ticked: m[1] !== ' ' })
  }
  return tasks
}

/**
 * BUILD_LOG lines to add: one for every ticked task that no line mentions yet.
 * @param {string} tasksMarkdown
 * @param {string} buildLog
 * @param {string} date  YYYY-MM-DD
 * @param {(taskNumber: number) => string | null} commitFor  short hash for a task's commit, if any
 * @returns {string[]}
 */
export function missingBuildLogLines(tasksMarkdown, buildLog, date, commitFor) {
  return parseTasks(tasksMarkdown)
    .filter((t) => t.ticked && !new RegExp(`\\bTask ${t.number}\\b`).test(buildLog))
    .map((t) => `- ${date}: Task ${t.number} done (${t.title}), commit ${commitFor(t.number) ?? 'pending'}`)
}

/**
 * One line for kiro-hook-runs.log.
 * @param {string} isoTime
 * @param {string} event
 * @param {string} detail
 * @returns {string}
 */
export function logLine(isoTime, event, detail) {
  return `${isoTime} ${event} ${detail}`.trimEnd() + '\n'
}

/**
 * True when a string looks like a literal secret, not a ${VAR} reference.
 * @param {unknown} value
 * @returns {boolean}
 */
function isLiteralSecret(value) {
  return typeof value === 'string' && value.length > 0 && !/^\$\{[^}]+\}$/.test(value) && !/^Bearer \$\{[^}]+\}$/.test(value)
}

/**
 * Turns the project copy of the agent into the user-level copy (the one Crew actually runs):
 * hook commands get absolute paths (and cd into the project), and the MCP servers are listed
 * in the agent itself. Throws on anything it cannot make safe, so a bad copy is never written.
 * @param {any} project  the parsed .kiro/agents/draw-motion-dev.json
 * @param {string} root  absolute path of the project
 * @param {Record<string, any>} mcpServers  servers from the project's .kiro/settings/mcp.json
 * @returns {any}
 */
export function toUserLevelAgent(project, root, mcpServers) {
  if (!project || typeof project !== 'object' || typeof project.name !== 'string') throw new Error('project agent has no name')
  if (!root.startsWith('/') && !/^[A-Za-z]:[\\/]/.test(root)) throw new Error('root must be an absolute path')
  const base = root.replace(/[\\/]+$/, '')

  const servers = { ...(project.mcpServers ?? {}), ...mcpServers }
  for (const [name, server] of Object.entries(servers)) {
    const s = /** @type {any} */ (server)
    if (!s || typeof s !== 'object') throw new Error(`MCP server "${name}" is not an object`)
    for (const group of ['headers', 'env']) {
      for (const [key, value] of Object.entries(s[group] ?? {})) {
        if (isLiteralSecret(value)) throw new Error(`MCP server "${name}" has a literal value in ${group}.${key}; use a \${VAR} reference`)
      }
    }
  }

  /** @type {Record<string, any[]>} */
  const hooks = {}
  for (const [event, entries] of Object.entries(project.hooks ?? {})) {
    hooks[event] = /** @type {any[]} */ (entries).map((entry) => {
      const m = /^node (scripts\/\S+)$/.exec(entry.command ?? '')
      if (!m) throw new Error(`hook command "${entry.command}" is not "node scripts/..."; cannot make it absolute`)
      return { ...entry, command: `cd "${base}" && node "${base}/${m[1]}"` }
    })
  }

  const { includeMcpJson: _unused, ...rest } = project
  void _unused
  return {
    ...rest,
    description: `${project.description} (User-level copy of ${base}/.kiro/agents/${project.name}.json, made by scripts/kiro-hooks/install-user-agent.mjs. Edit the project copy, then run that script again.)`,
    mcpServers: servers,
    hooks,
  }
}
