import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import editorCss from './editor.css?raw'

const rule = (sel: string) =>
  [...editorCss.matchAll(new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*{([^}]*)}`, 'g'))].map((m) => m[1]).join('\n')

describe('the dim behind windows (Figma 321:6262)', () => {
  it('is black at 70%, with no blur', () => {
    const r = rule('.dm-newscene-backdrop')
    expect(r).toMatch(/background:\s*rgb\(0 0 0 \/ 70%\)/)
    expect(r).not.toMatch(/backdrop-filter|blur/)
  })

  it('the Custom size, New scene and Export windows all use it', () => {
    for (const f of ['src/app/start/CustomSizeWindow.tsx', 'src/editor/NewSceneWindow.tsx', 'src/editor/export/ExportWindow.tsx']) {
      expect(readFileSync(f, 'utf8'), f).toMatch(/dm-newscene-backdrop/)
    }
  })
})

describe('"‹ Path n" button hover (James, 2026-11-26)', () => {
  it('turns #2A2622, darker than the #404040 page, and the arrow steps 2 px left', () => {
    expect(rule('.dm-backbtn:hover')).toMatch(/background:\s*#2a2622/)
    expect(rule('.dm-backbtn:hover')).not.toMatch(/#3c3835/)
    expect(rule('.dm-backbtn:hover img')).toMatch(/transform:\s*translateX\(-2px\)/)
    // darker than the page: compare the grey levels
    const level = (hex: string) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16)
    expect(level('#2a2622')).toBeLessThan(level('#404040'))
  })
})
