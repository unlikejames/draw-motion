// @ts-check
// Secrets and model-id check (Spec 5, .kiro/steering/ai-setup.md). Run by the git pre-commit hook on the staged changes:
//   node scripts/kiro-hooks/secrets-check.mjs
// Blocks the commit (exit 1) when an added line looks like an AWS access key or secret, or a Google API key. Flags (prints,
// exit 0) any model id other than Gemini 3.5 Flash (or Flash Lite) or Amazon Nova 2 Lite. The rules are plain functions, so they are
// tested in secrets-check.test.ts.
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

/**
 * The model ids the project may use: Gemini 3.5 Flash (live; Flash Lite allowed too) and Amazon Nova 2 Lite (the second option, as the
 * inference profile or the bare model id).
 */
export const ALLOWED_MODEL = /^(?:gemini-3\.5-flash(?:-lite)?|(?:[a-z]+\.)?amazon\.nova-2-lite-v1(?::0)?)$/

/** An AWS access key id: AKIA (long-term) or ASIA (temporary) and 16 capitals or digits. */
const ACCESS_KEY = /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/
/** A secret access key: 40 base64 characters given to something named like an AWS secret. */
const SECRET_KEY = /(?:aws_?secret_?access_?key|aws_?secret|secretAccessKey)["']?\s*[:=]\s*["']?[A-Za-z0-9/+=]{40}(?![A-Za-z0-9/+=])/i
/** A Google API key (Gemini, Maps...): AIza and 35 more letters, digits, - or _. */
const GOOGLE_KEY = /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/
/** Model ids as Bedrock and other providers write them. */
const MODEL_ID =
  /(?<![\w.$])(?:(?:us|eu|apac|global)\.)?(?:amazon|anthropic|meta|mistral|cohere|ai21|deepseek|openai|qwen|writer|stability)\.[a-z0-9]+-[\w.-]*(?::\d+)?|\b(?:gpt-[0-9o][\w.-]*|claude-[a-z0-9][\w.-]*|gemini-[0-9][\w.-]*|llama-?[0-9][\w.-]*)/gi

/**
 * The problems in one added line.
 * @param {string} line
 * @returns {{ kind: 'secret' | 'model', detail: string }[]}
 */
export function checkLine(line) {
  /** @type {{ kind: 'secret' | 'model', detail: string }[]} */
  const found = []
  if (ACCESS_KEY.test(line)) found.push({ kind: 'secret', detail: 'looks like an AWS access key id' })
  if (SECRET_KEY.test(line)) found.push({ kind: 'secret', detail: 'looks like an AWS secret access key' })
  if (GOOGLE_KEY.test(line)) found.push({ kind: 'secret', detail: 'looks like a Google API key' })
  for (const m of line.matchAll(MODEL_ID)) {
    const id = m[0].replace(/[.,;:)]+$/, '')
    if (!ALLOWED_MODEL.test(id)) found.push({ kind: 'model', detail: `model id "${id}" is not Gemini 3.5 Flash (or Flash Lite) or Amazon Nova 2 Lite` })
  }
  return found
}

/**
 * The added lines of a unified diff, with their file and line number.
 * @param {string} diff
 * @returns {{ file: string, line: number, text: string }[]}
 */
export function addedLines(diff) {
  /** @type {{ file: string, line: number, text: string }[]} */
  const out = []
  let file = ''
  let at = 0
  for (const raw of diff.split('\n')) {
    if (raw.startsWith('+++ ')) {
      file = raw.slice(4).replace(/^b\//, '')
      continue
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw)
    if (hunk) {
      at = Number(hunk[1])
      continue
    }
    if (raw.startsWith('+')) {
      out.push({ file, line: at, text: raw.slice(1) })
      at += 1
    } else if (!raw.startsWith('-') && !raw.startsWith('\\')) at += 1
  }
  return out
}

/**
 * Every problem in a diff.
 * @param {string} diff
 */
export function checkDiff(diff) {
  return addedLines(diff).flatMap((l) => checkLine(l.text).map((p) => ({ ...p, file: l.file, line: l.line })))
}

function main() {
  const diff = execFileSync('git', ['diff', '--cached', '--unified=0', '--no-color', '--no-ext-diff'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const problems = checkDiff(diff)
  const secrets = problems.filter((p) => p.kind === 'secret')
  for (const p of problems) console.log(`${p.kind === 'secret' ? 'BLOCKED' : 'FLAG'} ${p.file}:${p.line} ${p.detail}`)
  if (secrets.length > 0) {
    console.log('Commit blocked: remove the key. Keys belong in environment variables on the host, never in the repo.')
    process.exit(1)
  }
  if (problems.length > 0) console.log('Check the model ids above: Draw Motion uses Gemini 3.5 Flash, with Amazon Nova 2 Lite as the second option (.kiro/steering/ai-setup.md).')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
