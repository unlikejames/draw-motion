// @ts-check
// The small bits every Crew hook script needs: read Crew's note from stdin, find the project file a write touched, log one line.
import { appendFileSync, readFileSync } from 'node:fs'
import { isWriteTool, logLine, pathFromToolInput, toProjectPath } from './lib.mjs'

/**
 * Crew's note on stdin, as an object ({} when there is none).
 * @returns {any}
 */
export function readHookInput() {
  try {
    return JSON.parse(readFileSync(0, 'utf8'))
  } catch {
    return {}
  }
}

/**
 * The project-relative path of the file a write call touched, or null (not a write, or a file outside the project).
 * Crew sends no file path field, so the path is read from the tool's answer text (see pathFromToolResponse).
 * @param {any} input
 * @param {string} root
 * @returns {string | null}
 */
export function writtenProjectFile(input, root) {
  if (!isWriteTool(input?.tool_name)) return null
  const file = pathFromToolInput(input)
  return file ? toProjectPath(file, root) : null
}

/**
 * One line in kiro-hook-runs.log.
 * @param {string} root
 * @param {string} detail
 */
export function logRun(root, detail) {
  appendFileSync(`${root}/kiro-hook-runs.log`, logLine(new Date().toISOString(), 'postToolUse', detail))
}
