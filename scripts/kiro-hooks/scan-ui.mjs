// Runs the UI words and colours check (the same rules as the on-write-ui-words hook) over every UI file.
// Run: node scripts/kiro-hooks/scan-ui.mjs   (exits 1 when a file fails)
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { checkUiFile, isUiFile } from './ui-checks.mjs'

const root = process.cwd()
const palette = Object.keys(JSON.parse(readFileSync(join(root, 'scripts/kiro-hooks/palette.json'), 'utf8')).colours)
const files = []
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full)
    else files.push(relative(root, full))
  }
}
walk(join(root, 'src'))
let failed = 0
let checked = 0
for (const file of files.filter((f) => isUiFile(f) && !/\.test\.tsx?$/.test(f))) {
  checked++
  const problems = checkUiFile(readFileSync(join(root, file), 'utf8'), file, palette)
  if (problems.length > 0) {
    failed++
    for (const p of problems) console.log(typeof p === 'string' ? p : JSON.stringify(p))
  }
}
console.log(`checked ${checked} UI files, ${failed} with problems`)
process.exit(failed > 0 ? 1 : 0)
