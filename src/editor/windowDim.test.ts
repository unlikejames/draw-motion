import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import editorCss from './editor.css?raw'

const rule = (sel: string) =>
  [...editorCss.matchAll(new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*{([^}]*)}`, 'g'))].map((m) => m[1]).join('\n')

/** Every non-test .tsx file under a folder. */
function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return tsxFiles(p)
    return /\.tsx$/.test(n) && !/\.test\./.test(n) ? [p] : []
  })
}

describe('one dim and one lift for every window (James, 2026-11-26)', () => {
  it('.dm-dim is black at 70% with a background blur', () => {
    const r = rule('.dm-dim')
    expect(r).toMatch(/background:\s*rgb\(0 0 0 \/ 70%\)/)
    expect(r).toMatch(/backdrop-filter:\s*blur\(6px\)/)
    expect(r).toMatch(/position:\s*fixed/)
  })

  it('.dm-window lightens every window the same way (James, 27 Nov): #292524 surface, #36312F boxes, 1 px white 8% border', () => {
    const w = rule('.dm-window')
    expect(w).toMatch(/--dm-window-surface:\s*#292524/)
    expect(w).toMatch(/--dm-window-box:\s*#36312f/)
    expect(w).toMatch(/background:\s*var\(--dm-window-surface\)/)
    expect(rule('.dm-window::after')).toMatch(/inset:\s*0;[\s\S]*border:\s*1px solid rgb\(255 255 255 \/ 8%\);[\s\S]*border-radius:\s*inherit;[\s\S]*pointer-events:\s*none/)
    // each window uses the shared surface, and its boxes the shared box colour
    for (const s of ['.dm-customwin', '.dm-newscene', '.dm-exportwin', '.dm-guide']) expect(rule(s), s).toMatch(/background:\s*var\(--dm-window-surface\)/)
    for (const s of ['.dm-customwin__box', '.dm-customwin__preview', '.dm-customwin__cancel', '.dm-newscene__detail', '.dm-newscene__input', '.dm-exportwin__field', '.dm-exportwin__note', '.dm-exportwin__preview']) {
      expect(rule(s), s).toMatch(/background:\s*var\(--dm-window-box\)/)
    }
    // the dim, the purple buttons, the panels and the small popovers stay as they were
    expect(rule('.dm-customwin__use')).toMatch(/background:\s*#6b3fd8/)
    for (const s of ['.dm-exportpop']) expect(rule(s), s).toMatch(/background:\s*var\(--dm-panel\)/)
    expect(editorCss).toMatch(/--dm-panel:\s*#1c1917/i)
  })

  it('every window over the dim carries .dm-window', () => {
    const files = [...tsxFiles('src/editor'), ...tsxFiles('src/app')].map((f) => readFileSync(f, 'utf8'))
    for (const cls of ['dm-customwin', 'dm-newscene', 'dm-exportwin', 'dm-guide']) {
      expect(files.some((f) => new RegExp(`${cls} dm-window|"${cls}[^"]*dm-window`).test(f)), cls).toBe(true)
    }
  })

  it('.dm-window carries the New scene window\'s soft drop shadow; no window sets its own', () => {
    expect(rule('.dm-window')).toMatch(/box-shadow:\s*0 20px 40px -8px rgb\(16 24 40 \/ 10%\)/)
    for (const w of ['.dm-newscene', '.dm-customwin', '.dm-exportwin']) expect(rule(w), w).not.toMatch(/box-shadow/)
    expect(editorCss).not.toMatch(/dm-newscene-backdrop/)
  })

  it('the New scene, Custom size and Export windows use both', () => {
    for (const f of ['src/app/start/CustomSizeWindow.tsx', 'src/editor/NewSceneWindow.tsx', 'src/editor/export/ExportWindow.tsx']) {
      const src = readFileSync(f, 'utf8')
      expect(src, f).toMatch(/className="dm-dim"/)
      expect(src, f).toMatch(/className="dm-[a-z]+ dm-window"/)
    }
  })

  it('every window in the app (aria-modal) sits on the shared dim', () => {
    for (const f of [...tsxFiles('src/app'), ...tsxFiles('src/editor')]) {
      const src = readFileSync(f, 'utf8')
      if (/aria-modal="true"/.test(src)) expect(src, f).toMatch(/className="dm-dim"/)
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
