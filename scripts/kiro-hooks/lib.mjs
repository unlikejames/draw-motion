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
  return typeof name === 'string' && WRITE_TOOL.test(name)
}

/**
 * Finds the file a write tool touched in the hook's stdin JSON.
 * @param {any} input
 * @returns {string | null}
 */
export function pathFromToolInput(input) {
  const toolInput = input && typeof input === 'object' ? input.tool_input : undefined
  if (!toolInput || typeof toolInput !== 'object') return null
  for (const key of ['path', 'file_path', 'filePath', 'target_file', 'file']) {
    const value = toolInput[key]
    if (typeof value === 'string' && value) return value
  }
  if (Array.isArray(toolInput.paths) && typeof toolInput.paths[0] === 'string') return toolInput.paths[0]
  return null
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
