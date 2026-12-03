import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import editorCss from './editor.css?raw'

const rule = (sel: string) =>
  [...editorCss.matchAll(new RegExp(`(?:^|[\\n}])\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*{([^}]*)}`, 'g'))].map((m) => m[1]).join('\n')

/** Every non-test .tsx file under a folder. */
function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return tsxFiles(p)
    return /\.tsx$/.test(n) && !/\.test\./.test(n) ? [p] : []
  })
}

describe('the dims and windows, as in Figma "Apple look" (28 Nov; Figma wins)', () => {
  it('.dm-dim is black at 70% (Custom size 400:13781, no blur); the guide adds blur 8; New scene and Export use the scrim', () => {
    const r = rule('.dm-dim')
    expect(r).toMatch(/background:\s*rgb\(0 0 0 \/ 70%\)/)
    expect(r).not.toMatch(/backdrop-filter/)
    expect(r).toMatch(/position:\s*fixed/)
    expect(rule('.dm-dim--blur')).toMatch(/backdrop-filter:\s*blur\(8px\)/)
    const scrim = rule('.dm-dim--scrim')
    expect(scrim).toMatch(/background:\s*rgb\(28 25 23 \/ 35%\)/)
    expect(scrim).toMatch(/backdrop-filter:\s*blur\(20px\)/)
  })

  it('each window has Figma\'s own surface, corners and shadow, and no edge', () => {
    expect(editorCss).not.toMatch(/\.dm-window::after/)
    // the shared defaults sit in :where() so each window's own surface and shadow win (29 Nov)
    expect(rule(':where(.dm-window)')).toMatch(/--dm-window-surface:\s*#292524;[^}]*box-shadow:\s*0 20px 48px 0 rgb\(0 0 0 \/ 50%\)/)
    const custom = rule('.dm-customwin')
    expect(custom).toMatch(/--dm-window-surface:\s*#26221f/)
    expect(custom).toMatch(/--dm-window-box:\s*#2e2a25/)
    expect(custom).toMatch(/border-radius:\s*var\(--dm-win-radius\)/)
    expect(custom).toMatch(/padding:\s*var\(--dm-win-pad-top\) var\(--dm-win-pad\) var\(--dm-win-pad\)/)
    const guide = rule('.dm-guide')
    expect(guide).toMatch(/--dm-window-surface:\s*#1c1917/)
    expect(guide).toMatch(/border-radius:\s*28px/)
    const scene = rule('.dm-newscene')
    expect(scene).toMatch(/--dm-window-surface:\s*#1c1917/)
    expect(scene).toMatch(/border-radius:\s*28px/)
    expect(scene).toMatch(/box-shadow:\s*0 20px 40px -8px rgb\(16 24 40 \/ 10%\)/)
    for (const s of ['.dm-customwin', '.dm-newscene', '.dm-guide']) expect(rule(s), s).toMatch(/background:\s*var\(--dm-window-surface\)/)
    for (const s of ['.dm-customwin__box', '.dm-customwin__preview', '.dm-newscene__detail', '.dm-newscene__input']) expect(rule(s), s).toMatch(/background:\s*var\(--dm-window-box\)/)
    // the purple buttons stay as they were; the export popover is the Apple look's frosted menu (James, 3 Dec)
    expect(rule('.dm-customwin__use')).toMatch(/background:\s*#6b3fd8/)
    expect(rule('.dm-exportpop')).toMatch(/background:\s*var\(--dm-glass-fill\)/)
    expect(editorCss).toMatch(/--dm-panel:\s*#1c1917/i)
  })

  it('every window over the dim carries .dm-window', () => {
    const files = [...tsxFiles('src/editor'), ...tsxFiles('src/app')].map((f) => readFileSync(f, 'utf8'))
    for (const cls of ['dm-customwin', 'dm-newscene', 'dm-exportwin', 'dm-guide']) {
      expect(files.some((f) => new RegExp(`${cls} dm-window|"${cls}[^"]*dm-window`).test(f)), cls).toBe(true)
    }
  })

  it('each window sits on its Figma dim', () => {
    const dimOf = (f: string) => /className="(dm-dim[^"]*)"/.exec(readFileSync(f, 'utf8'))?.[1]
    expect(dimOf('src/app/start/CustomSizeWindow.tsx')).toBe('dm-dim')
    expect(dimOf('src/app/guide/IntroGuide.tsx')).toBe('dm-dim dm-dim--blur')
    expect(dimOf('src/editor/NewSceneWindow.tsx')).toBe('dm-dim dm-dim--scrim')
    expect(dimOf('src/editor/export/ExportWindow.tsx')).toBe('dm-dim dm-dim--scrim')
  })

  it('every window in the app (aria-modal) sits on a dim', () => {
    for (const f of [...tsxFiles('src/app'), ...tsxFiles('src/editor')]) {
      const src = readFileSync(f, 'utf8')
      // the result stage is a full screen of its own (Figma 06): its scrim is #120F0F at 90% with a 20 px blur
      if (f.endsWith('stage/ResultStage.tsx')) {
        expect(src).toMatch(/className="dm-rstage__scrim"/)
        continue
      }
      if (/aria-modal="true"/.test(src)) expect(src, f).toMatch(/className="dm-dim[" ]/)
    }
  })
})

describe('"‹ Path n" button hover (James, 2026-11-26)', () => {
  it('turns #2A2622, darker than the #404040 page, and the arrow steps 2 px left', () => {
    expect(rule('.dm-backbtn:hover')).toMatch(/background:\s*#2a2622/)
    expect(rule('.dm-backbtn:hover')).not.toMatch(/#3c3835/)
    expect(rule('.dm-backbtn:hover img')).toMatch(/transform:\s*translateX\(-2px\)/)
    const level = (hex: string) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16)
    expect(level('#2a2622')).toBeLessThan(level('#404040'))
  })
})
