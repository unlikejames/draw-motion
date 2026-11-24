import { existsSync, readFileSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { accessibilityTests, checkUiFile, findBannedWords, findOffPalette, isUiFile, normalizeHex, stripComments, userFacingText } from './ui-checks.mjs'

const HERE = fileURLToPath(new URL('.', import.meta.url)).replace(/\/$/, '')
const PALETTE = Object.keys(JSON.parse(readFileSync(`${HERE}/palette.json`, 'utf8')).colours)
const FIXTURE = `${HERE}/fixtures/project`

describe('which files the UI checks look at', () => {
  it('source and styles in src/ui and src/editor, never tests or other folders', () => {
    for (const f of ['src/ui/Button.tsx', 'src/ui/ui.css', 'src/editor/panels/FeelCard.tsx', 'src/editor/editor.css', 'src/editor/words.ts']) expect(isUiFile(f)).toBe(true)
    for (const f of ['src/ui/ui.test.tsx', 'src/editor/panels/FeelCard.test.tsx', 'src/engine/path.ts', 'src/app/dev/DevPage.tsx', 'docs/x.md', null]) expect(isUiFile(f)).toBe(false)
  })
})

describe('stripComments', () => {
  it('blanks comments, keeps the line count and the strings', () => {
    const src = "const a = 'x' // keyframe\n/* layer\n   track */ const b = \"y\"\nconst url = 'https://x.y/z'\n"
    const out = stripComments(src)
    expect(out.split('\n')).toHaveLength(src.split('\n').length)
    expect(out).not.toMatch(/keyframe|layer|track/)
    expect(out).toContain("'https://x.y/z'")
    expect(out).toContain('"y"')
  })

  it('[PBT] never changes the length or the line breaks', () => {
    fc.assert(fc.property(fc.string({ maxLength: 120 }), (s) => {
      const out = stripComments(s)
      expect(out.length).toBe(s.length)
      expect([...out].filter((c) => c === '\n').length).toBe([...s].filter((c) => c === '\n').length)
    }))
  })

  it('CSS has block comments only', () => {
    expect(stripComments('a { color: red } /* layer */ // not a comment in css\n', true)).toContain('// not a comment in css')
  })
})

describe('banned words', () => {
  it('finds jargon in strings and JSX text, with the right line', () => {
    const src = "const a = 1\nexport const hint = 'Drag the keyframe'\nconst x = <p>Fix the Bézier curve</p>\nconst l = <button aria-label=\"Open the timeline\">go</button>\n"
    expect(findBannedWords(src, 'src/editor/A.tsx').map((h) => [h.line, h.word.toLowerCase()])).toEqual([
      [2, 'keyframe'],
      [3, 'bézier'],
      [4, 'timeline'],
    ])
  })

  it('leaves comments, identifiers, import paths and plain words alone', () => {
    const src = "// the layer order\nimport { layerCalls } from './layers/track'\nconst eased = 'Eases in and out'\n/** timeline */\nexport const layerCount = 2\n"
    expect(findBannedWords(src, 'src/editor/A.ts')).toEqual([])
  })

  it('CSS: only content strings count', () => {
    expect(findBannedWords("a::after { content: 'layer'; }\n.layer { color: red }\n", 'src/editor/a.css').map((h) => h.line)).toEqual([1])
  })

  it('userFacingText skips import paths and class-like strings', () => {
    expect(userFacingText("import x from './a'\nconst c = 'dm-card'\nconst t = 'Show line'").map((t) => t.text)).toEqual(['dm-card', 'Show line'])
  })

  it('[PBT] a banned word in a string literal is always found, whatever surrounds it', () => {
    fc.assert(
      fc.property(fc.constantFrom('keyframe', 'timeline', 'easing', 'Bézier', 'layer', 'track', 'interpolation'), fc.stringMatching(/^[a-z ]{0,12}$/), fc.stringMatching(/^[a-z ]{0,12}$/), (word, before, after) => {
        const src = `export const t = '${before} ${word} ${after}'\n`
        expect(findBannedWords(src, 'src/editor/A.ts')).toHaveLength(1)
      }),
    )
  })
})

describe('colours outside the palette', () => {
  it('normalizes short, long and alpha colours, and ignores things that are not colours', () => {
    expect(normalizeHex('#FFF')).toBe('#ffffff')
    expect(normalizeHex('#6366F1')).toBe('#6366f1')
    expect(normalizeHex('#6366f1cc')).toBe('#6366f1')
    expect(normalizeHex('#12345')).toBeNull()
    expect(normalizeHex('#main')).toBeNull()
  })

  it('flags a colour that is not in the palette, with its line, and allows palette colours in any case', () => {
    const src = "const a = '#6366F1'\nconst b = '#123456'\n.x { color: #FFFFFF; background: #abc }\n"
    expect(findOffPalette(src, 'src/editor/A.ts', PALETTE)).toEqual([
      { line: 2, colour: '#123456' },
      { line: 3, colour: '#aabbcc' },
    ])
  })

  it('does not flag a colour that only appears in a comment', () => {
    expect(findOffPalette('// was #123456\n/* #654321 */\n', 'src/editor/A.ts', PALETTE)).toEqual([])
  })

  it('[PBT] every palette colour is allowed, in any letter case', () => {
    fc.assert(fc.property(fc.constantFrom(...PALETTE), fc.boolean(), (colour, upper) => {
      const c = upper ? colour.toUpperCase() : colour
      expect(findOffPalette(`const c = '${c}'\n`, 'src/editor/A.ts', PALETTE)).toEqual([])
    }))
  })

  it('the palette file is valid: lower-case #rrggbb, each with a source', () => {
    const colours = JSON.parse(readFileSync(`${HERE}/palette.json`, 'utf8')).colours as Record<string, string>
    for (const [c, why] of Object.entries(colours)) {
      expect(c).toMatch(/^#[0-9a-f]{6}$/)
      expect(why.length).toBeGreaterThan(5)
    }
  })

  it('the Figma danger colours and the old off-palette red: the old red is flagged', () => {
    expect(PALETTE).toContain('#fca5a5')
    expect(PALETTE).not.toContain('#b91c1c')
  })
})

describe('checkUiFile', () => {
  it('reports file:line for both kinds, in line order, and nothing for non-UI files', () => {
    const src = "export const a = '#123456'\nexport const b = 'Open the timeline'\n"
    const out = checkUiFile(src, 'src/editor/A.ts', PALETTE)
    expect(out).toHaveLength(2)
    expect(out[0]).toMatch(/^src\/editor\/A\.ts:1 /)
    expect(out[1]).toMatch(/^src\/editor\/A\.ts:2 .*timeline/)
    expect(checkUiFile(src, 'src/engine/A.ts', PALETTE)).toEqual([])
    expect(checkUiFile(src, 'src/editor/A.test.ts', PALETTE)).toEqual([])
  })
})

describe('accessibilityTests', () => {
  it('picks the accessibility tests and the shared control tests', () => {
    const files = ['src/editor/accessibility.test.tsx', 'src/editor/Bars.test.tsx', 'src/ui/ui.test.tsx', 'src/ui/a11y.test.ts', 'src/editor/panels/FeelCard.test.tsx']
    expect(accessibilityTests(files)).toEqual(['src/editor/accessibility.test.tsx', 'src/ui/a11y.test.ts', 'src/ui/ui.test.tsx'])
    expect(accessibilityTests([])).toEqual([])
  })
})

describe('the two scripts, as Crew runs them (the real note: no tool_input, the path in the answer text)', () => {
  const note = (title: string, file: string) => JSON.stringify({ hook_event_name: 'PostToolUse', cwd: '/', tool_name: title, tool_response: { output: `{"message": "Created the ${file} file."}` } })
  const run = (script: string, stdin: string) => spawnSync(process.execPath, [`${HERE}/${script}`], { cwd: FIXTURE, input: stdin, encoding: 'utf8' })
  const log = `${FIXTURE}/kiro-hook-runs.log`
  const logText = () => (existsSync(log) ? readFileSync(log, 'utf8') : '')

  it('on-write-ui-words: a bad file exits 1 with file:line details and logs FAIL', () => {
    rmSync(log, { force: true })
    const r = run('on-write-ui-words.mjs', note('Write File', `${FIXTURE}/src/editor/Bad.ts`))
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('src/editor/Bad.ts:2')
    expect(r.stderr).toContain('keyframe')
    expect(r.stderr).toContain('#123456')
    expect(logText()).toMatch(/postToolUse ui-words src\/editor\/Bad\.ts -> FAIL 2 problem/)
  })

  it('on-write-ui-words: a clean file exits 0 and logs PASS', () => {
    rmSync(log, { force: true })
    const r = run('on-write-ui-words.mjs', note('Write File', `${FIXTURE}/src/editor/Good.ts`))
    expect(r.status).toBe(0)
    expect(logText()).toMatch(/ui-words src\/editor\/Good\.ts -> PASS/)
  })

  it('both scripts do nothing (exit 0, no log line) for a write outside src/ui and src/editor, a read, a shell command or no note', () => {
    for (const script of ['on-write-ui-words.mjs', 'on-write-a11y.mjs']) {
      for (const stdin of [note('Write File', `${FIXTURE}/src/engine/Other.ts`), note('Read File', `${FIXTURE}/src/editor/Bad.ts`), note('cd "/x" && echo write > src/editor/Bad.ts', `${FIXTURE}/src/editor/Bad.ts`), '', '{}']) {
        rmSync(log, { force: true })
        const r = run(script, stdin)
        expect(r.status, `${script} ${stdin.slice(0, 40)}`).toBe(0)
        expect(logText()).toBe('')
      }
    }
  })

  it('on-write-a11y: finds no accessibility tests in the fixture project, so it does nothing and exits 0', () => {
    rmSync(log, { force: true })
    const r = run('on-write-a11y.mjs', note('Write File', `${FIXTURE}/src/editor/Good.ts`))
    expect(r.status).toBe(0)
    expect(logText()).toBe('')
  })
})
