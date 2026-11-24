// @ts-check
// The rules of .kiro/hooks/ui-words-check, as plain functions: jargon in user-facing text, and colours outside the palette.
// No file or network access here, so they are fast to test. The hook script (on-write-ui-words.mjs) does the I/O.

/**
 * Words the product rules ban from the screen (product.md and the ui-words-check hook).
 * "layer" and "track" are included: the user talks about paths, not layers or tracks.
 */
export const BANNED = /\b(keyframes?|timeline|easing|b[eé]zier|layers?|tracks?|interpolation)\b/i

/** Files the UI checks cover: source and styles in src/ui and src/editor, never tests. */
const UI_FILE = /^src\/(ui|editor)\/(?:.+\/)?[^/]+\.(?:tsx?|css)$/
const TEST_FILE = /\.test\.[^/]+$/

/**
 * @param {string | null} relativePath
 * @returns {boolean}
 */
export function isUiFile(relativePath) {
  return !!relativePath && UI_FILE.test(relativePath) && !TEST_FILE.test(relativePath)
}

/**
 * Blanks out comments but keeps every line break and every character position, so line numbers stay right.
 * Strings are left alone (a `//` inside a string is not a comment).
 * @param {string} source
 * @param {boolean} css  true for CSS, which has no `//` comments
 * @returns {string}
 */
export function stripComments(source, css = false) {
  let out = ''
  let i = 0
  /** @type {string | null} */
  let quote = null
  while (i < source.length) {
    const c = source[i] ?? ''
    const next = source[i + 1] ?? ''
    if (quote) {
      out += c
      if (c === '\\') {
        out += next
        i += 2
        continue
      }
      if (c === quote) quote = null
      i += 1
      continue
    }
    if (c === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2)
      const stop = end < 0 ? source.length : end + 2
      out += source.slice(i, stop).replace(/[^\n]/g, ' ')
      i = stop
      continue
    }
    if (!css && c === '/' && next === '/') {
      const end = source.indexOf('\n', i)
      const stop = end < 0 ? source.length : end
      out += ' '.repeat(stop - i)
      i = stop
      continue
    }
    if (!css && (c === '"' || c === "'" || c === '`')) quote = c
    out += c
    i += 1
  }
  return out
}

/**
 * The parts of a TS or TSX file a person can read on screen: string literals and JSX text.
 * Identifiers (a function called `layerCalls`) are not user-facing and are skipped.
 * @param {string} code  already stripped of comments
 * @returns {{ text: string, line: number }[]}
 */
export function userFacingText(code) {
  /** @type {{ text: string, line: number }[]} */
  const found = []
  const lineAt = (/** @type {number} */ index) => code.slice(0, index).split('\n').length
  for (const m of code.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) {
    const text = m[2] ?? ''
    // an import path or a class name is code, not words on screen
    if (/^[./@]/.test(text) && !/\s/.test(text)) continue
    found.push({ text, line: lineAt(m.index ?? 0) })
  }
  for (const m of code.matchAll(/>([^<>{}=;\n][^<>{}]*)</g)) {
    const text = (m[1] ?? '').trim()
    if (text) found.push({ text, line: lineAt((m.index ?? 0) + 1) })
  }
  return found
}

/**
 * @param {string} source
 * @param {string} relativePath
 * @returns {{ line: number, word: string, text: string }[]}
 */
export function findBannedWords(source, relativePath) {
  if (/\.css$/.test(relativePath)) {
    // CSS holds no words for the screen except `content: '...'`
    const css = stripComments(source, true)
    return [...css.matchAll(/content:\s*(["'])(.*?)\1/g)].flatMap((m) => {
      const hit = BANNED.exec(m[2] ?? '')
      return hit ? [{ line: css.slice(0, m.index ?? 0).split('\n').length, word: hit[1] ?? '', text: m[2] ?? '' }] : []
    })
  }
  const code = stripComments(source)
  return userFacingText(code)
    .flatMap(({ text, line }) => {
      const hit = BANNED.exec(text)
      return hit ? [{ line, word: hit[1] ?? '', text: text.slice(0, 80) }] : []
    })
    .sort((a, b) => a.line - b.line)
}

/**
 * Hard-coded hex colours that are not in the palette.
 * @param {string} source
 * @param {string} relativePath
 * @param {Iterable<string>} palette  lower-case #rrggbb values
 * @returns {{ line: number, colour: string }[]}
 */
export function findOffPalette(source, relativePath, palette) {
  const allowed = new Set([...palette].map((c) => c.toLowerCase()))
  const code = stripComments(source, /\.css$/.test(relativePath))
  /** @type {{ line: number, colour: string }[]} */
  const out = []
  for (const m of code.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
    const colour = normalizeHex(m[0])
    if (!colour || allowed.has(colour)) continue
    out.push({ line: code.slice(0, m.index ?? 0).split('\n').length, colour })
  }
  return out
}

/**
 * "#FFF" becomes "#ffffff"; an 8-digit colour loses its alpha pair; anything that is not a colour is null.
 * An id selector or an anchor such as "#main" is not a colour (its length is not 3, 4, 6 or 8).
 * @param {string} hex
 * @returns {string | null}
 */
export function normalizeHex(hex) {
  const digits = hex.slice(1).toLowerCase()
  if (!/^[0-9a-f]+$/.test(digits)) return null
  if (digits.length === 3 || digits.length === 4) return `#${[...digits.slice(0, 3)].map((d) => d + d).join('')}`
  if (digits.length === 6 || digits.length === 8) return `#${digits.slice(0, 6)}`
  return null
}

/**
 * Everything the ui-words-check hook looks for, as report lines ("src/x.tsx:12  ..."). Empty means clean.
 * @param {string} source
 * @param {string} relativePath
 * @param {Iterable<string>} palette
 * @returns {string[]}
 */
export function checkUiFile(source, relativePath, palette) {
  if (!isUiFile(relativePath)) return []
  const words = findBannedWords(source, relativePath).map((w) => `${relativePath}:${w.line}  the word "${w.word}" is jargon here ("${w.text}"). Use a plain word: feel, path, speed, corner point, smooth point.`)
  const colours = findOffPalette(source, relativePath, palette).map((c) => `${relativePath}:${c.line}  the colour ${c.colour} is not in the palette. Read it from Figma and add it to scripts/kiro-hooks/palette.json, or use a palette colour.`)
  return [...words, ...colours].sort((a, b) => Number(/:(\d+)/.exec(a)?.[1]) - Number(/:(\d+)/.exec(b)?.[1]))
}

/**
 * The accessibility test files to run after a UI write: every test whose name says accessibility, plus the shared control tests.
 * @param {string[]} files  project-relative paths of all test files under src/ui and src/editor
 * @returns {string[]}
 */
export function accessibilityTests(files) {
  const named = files.filter((f) => /(accessib|a11y)/i.test(f))
  const shared = files.filter((f) => f === 'src/ui/ui.test.tsx')
  return [...new Set([...named, ...shared])].sort()
}
